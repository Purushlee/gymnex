import os
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["APP_ENV"] = "test"

from app.core.config import get_settings
from app.database.base import Base
from app.database.session import get_db
from app.main import app as fastapi_app
import app.models  # noqa: F401
from app.models.attendance import AttendanceLog, MemberReward
from app.models.profiles import MemberProfile, TrainerProfile
from app.models.workout import DailyWorkout
from app.services.attendance_service import calculate_streaks
from app.services.seed_service import seed_demo_data
from app.utils.rate_limit import auth_rate_limiter
from app.utils.time import gym_today


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_gymnex.db"
    test_engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False}, future=True)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine, future=True)

    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    fastapi_app.dependency_overrides[get_db] = override_get_db
    auth_rate_limiter.reset()

    db = TestingSessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()

    with TestClient(fastapi_app) as tc:
        yield tc, TestingSessionLocal

    fastapi_app.dependency_overrides.clear()
    test_engine.dispose()


def _login(tc: TestClient, email: str, password: str = "Gymnex@123") -> dict:
    res = tc.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_role_logins_and_rbac_enforcement(client):
    tc, _ = client
    owner_auth = _login(tc, "owner@gymnex.com")
    trainer_auth = _login(tc, "trainer@gymnex.com")
    member_auth = _login(tc, "member1@gymnex.com")

    assert owner_auth["user"]["role"] == "owner"
    assert trainer_auth["user"]["role"] == "trainer"
    assert member_auth["user"]["role"] == "member"

    # Cross-role access checks
    assert tc.get("/api/v1/owner/dashboard", headers=_auth_header(trainer_auth["access_token"])).status_code == 403
    assert tc.get("/api/v1/owner/dashboard", headers=_auth_header(member_auth["access_token"])).status_code == 403
    assert tc.get("/api/v1/trainer/clients", headers=_auth_header(member_auth["access_token"])).status_code == 403
    assert tc.get("/api/v1/trainer/clients", headers=_auth_header(owner_auth["access_token"])).status_code == 403
    assert tc.get("/api/v1/member/dashboard", headers=_auth_header(trainer_auth["access_token"])).status_code == 403

    # Unauthenticated rejected
    assert tc.get("/api/v1/owner/dashboard").status_code == 401

    # Logout invalidates token
    assert tc.post("/api/v1/auth/logout", headers=_auth_header(member_auth["access_token"])).status_code == 200
    assert tc.get("/api/v1/auth/me", headers=_auth_header(member_auth["access_token"])).status_code == 401


def test_payment_utr_approval_rejection_and_plan_snapshot(client):
    tc, _ = client
    owner_token = _login(tc, "owner@gymnex.com")["access_token"]
    member2_token = _login(tc, "member2@gymnex.com")["access_token"]

    # Duplicate UTR rejected
    dup_res = tc.post(
        "/api/v1/payments",
        json={"plan_id": 1, "utr_number": "UTR20260001001"},
        headers=_auth_header(member2_token),
    )
    assert dup_res.status_code == 409

    # Submit valid UTR
    pay_res = tc.post(
        "/api/v1/payments",
        json={"plan_id": 1, "utr_number": "UTR9988776655"},
        headers=_auth_header(member2_token),
    )
    assert pay_res.status_code == 201
    pay_id = pay_res.json()["id"]
    assert pay_res.json()["status"] == "pending"

    # Owner updates plan price AFTER payment submitted -> snapshot must remain ₹1000
    upd_plan = tc.put(
        "/api/v1/owner/plans/1",
        json={"amount": 1500, "duration_days": 45},
        headers=_auth_header(owner_token),
    )
    assert upd_plan.status_code == 200

    # Approve payment -> activates subscription with original 30-day / ₹1000 snapshot
    app_res = tc.patch(f"/api/v1/owner/payments/{pay_id}/approve", headers=_auth_header(owner_token))
    assert app_res.status_code == 200
    assert "GNX-RCP-" in app_res.json()["receipt_number"]

    sub_res = tc.get("/api/v1/members/me/subscription", headers=_auth_header(member2_token))
    assert sub_res.status_code == 200
    current = sub_res.json()["current_subscription"]
    assert current["status"] == "active"
    assert current["amount"] == 1000.0
    assert current["duration_days"] == 30

    # Submit another payment and reject it -> must not activate subscription
    pay2 = tc.post(
        "/api/v1/payments",
        json={"plan_id": 2, "utr_number": "UTR1122334455"},
        headers=_auth_header(member2_token),
    )
    assert pay2.status_code == 201
    rej_res = tc.patch(
        f"/api/v1/owner/payments/{pay2.json()['id']}/reject",
        json={"reason": "UTR not found in bank statement"},
        headers=_auth_header(owner_token),
    )
    assert rej_res.status_code == 200
    assert rej_res.json()["status"] == "rejected"


def test_trainer_permissions_exercise_ownership_and_workout_snapshot(client):
    tc, _ = client
    trainer1_token = _login(tc, "trainer@gymnex.com")["access_token"]
    trainer2_token = _login(tc, "trainer2@gymnex.com")["access_token"]
    member2_token = _login(tc, "member2@gymnex.com")["access_token"]

    # Trainer 1 creates custom exercise
    ex_res = tc.post(
        "/api/v1/trainer/exercises",
        json={
            "name": "Cable Face Pull",
            "muscle_group": "Shoulders",
            "equipment": "Cable",
            "difficulty": "Beginner",
            "instructions": "Pull rope toward forehead",
            "default_sets": 3,
            "default_reps": 15,
            "default_rest_seconds": 45,
        },
        headers=_auth_header(trainer1_token),
    )
    assert ex_res.status_code == 201
    ex_id = ex_res.json()["id"]

    # Trainer 2 cannot edit Trainer 1's custom exercise or global default exercise (#1)
    assert (
        tc.put(
            f"/api/v1/trainer/exercises/{ex_id}",
            json={"name": "Hijacked Name"},
            headers=_auth_header(trainer2_token),
        ).status_code
        == 403
    )
    assert (
        tc.put(
            "/api/v1/trainer/exercises/1",
            json={"name": "Hijacked Global"},
            headers=_auth_header(trainer1_token),
        ).status_code
        == 403
    )

    # Trainer 2 cannot assign workout to Member 1 (no accepted connection)
    today_str = gym_today("Asia/Kolkata").isoformat()
    unconn_res = tc.post(
        "/api/v1/trainer/workouts",
        json={
            "member_id": 1,
            "workout_date": today_str,
            "title": "Unauthorized Workout",
            "exercises": [{"exercise_id": 1, "target_sets": 3, "target_reps": 10, "rest_seconds": 60}],
        },
        headers=_auth_header(trainer2_token),
    )
    assert unconn_res.status_code == 403

    # Accept Member 2 request for Trainer 1, assign custom exercise, then edit custom exercise -> snapshot preserved!
    reqs = tc.get("/api/v1/trainer/requests", headers=_auth_header(trainer1_token)).json()
    pending_req = next(r for r in reqs if r["status"] == "pending")
    assert (
        tc.patch(
            f"/api/v1/trainer/requests/{pending_req['id']}",
            json={"action": "accept"},
            headers=_auth_header(trainer1_token),
        ).status_code
        == 200
    )

    assigned = tc.post(
        "/api/v1/trainer/workouts",
        json={
            "member_id": pending_req["member_id"],
            "workout_date": today_str,
            "title": "Shoulder Stability",
            "exercises": [{"exercise_id": ex_id, "target_sets": 2, "target_reps": 15, "rest_seconds": 45}],
        },
        headers=_auth_header(trainer1_token),
    )
    assert assigned.status_code == 201

    # Trainer 1 edits custom exercise name
    assert (
        tc.put(
            f"/api/v1/trainer/exercises/{ex_id}",
            json={"name": "Rear Delt Cable Pull"},
            headers=_auth_header(trainer1_token),
        ).status_code
        == 200
    )

    # Member 2 still sees original snapshot name "Cable Face Pull"
    m2_today = tc.get("/api/v1/member/workouts/today", headers=_auth_header(member2_token)).json()
    assert m2_today["workout"]["exercises"][0]["name"] == "Cable Face Pull"


def test_workout_set_completion_verification_attendance_and_30_day_reward_engine(client):
    tc, SessionLocal = client
    member1_token = _login(tc, "member1@gymnex.com")["access_token"]
    trainer1_token = _login(tc, "trainer@gymnex.com")["access_token"]

    # Member 1 starts with 29-day streak and 7-day reward already earned
    att_before = tc.get("/api/v1/member/attendance", headers=_auth_header(member1_token)).json()
    assert att_before["stats"]["current_streak"] == 29
    assert att_before["stats"]["total_leave"] == 0

    today_res = tc.get("/api/v1/member/workouts/today", headers=_auth_header(member1_token)).json()
    workout = today_res["workout"]
    assert workout is not None
    assert workout["status"] == "assigned"

    # Trying to submit before sets are complete must fail
    early_finish = tc.post(
        f"/api/v1/member/workouts/{workout['id']}/finish",
        headers=_auth_header(member1_token),
    )
    assert early_finish.status_code == 400

    # Complete all sets except the last one, then verify persistence across re-fetch
    all_sets = [s for ex in workout["exercises"] for s in ex["sets"]]
    for s in all_sets[:-1]:
        r = tc.post(
            f"/api/v1/member/workouts/{workout['id']}/sets/{s['id']}/complete",
            json={"completed": True, "actual_reps": 12},
            headers=_auth_header(member1_token),
        )
        assert r.status_code == 200

    resumed = tc.get("/api/v1/member/workouts/today", headers=_auth_header(member1_token)).json()["workout"]
    assert resumed["status"] == "in_progress"
    assert resumed["completed_sets"] == len(all_sets) - 1

    # Complete final set and submit for trainer verification
    last_set = all_sets[-1]
    tc.post(
        f"/api/v1/member/workouts/{workout['id']}/sets/{last_set['id']}/complete",
        json={"completed": True, "actual_reps": 12},
        headers=_auth_header(member1_token),
    )

    submit_res = tc.post(
        f"/api/v1/member/workouts/{workout['id']}/finish",
        json={"member_notes": "All sets done cleanly"},
        headers=_auth_header(member1_token),
    )
    assert submit_res.status_code == 200
    assert submit_res.json()["attendance_status"] == "pending_verification"
    # Streak stays 29 until trainer verifies!
    assert submit_res.json()["streaks"]["current_streak"] == 29

    # Trainer sees workout in verification queue and approves mission
    queue = tc.get("/api/v1/trainer/verifications?status_filter=pending_verification", headers=_auth_header(trainer1_token)).json()
    assert any(w["id"] == workout["id"] for w in queue)

    approve_res = tc.post(
        f"/api/v1/trainer/verifications/{workout['id']}/review",
        json={
            "approve_mission": True,
            "trainer_feedback": "Solid form across all 3 exercises",
            "exercises": [
                {"workout_exercise_id": ex["id"], "action": "confirm"} for ex in workout["exercises"]
            ],
        },
        headers=_auth_header(trainer1_token),
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "verified"
    assert approve_res.json()["streaks"]["current_streak"] == 30

    # Calling finish again must NOT create duplicate attendance or duplicate 30-day reward
    finish_again = tc.post(
        f"/api/v1/member/workouts/{workout['id']}/finish",
        headers=_auth_header(member1_token),
    )
    assert finish_again.status_code == 200

    rewards_res = tc.get("/api/v1/member/rewards", headers=_auth_header(member1_token)).json()
    milestones = [r["milestone_days"] for r in rewards_res["rewards"]]
    assert milestones == [7, 30]

    # Redeem 30-day reward
    r30 = next(r for r in rewards_res["rewards"] if r["milestone_days"] == 30)
    redeem_res = tc.post(f"/api/v1/member/rewards/{r30['id']}/redeem", headers=_auth_header(member1_token))
    assert redeem_res.status_code == 200
    assert redeem_res.json()["status"] == "redeemed"

    # Verify DB uniqueness & rest-day / past-leave logic directly
    db = SessionLocal()
    try:
        m2 = db.query(MemberProfile).filter(MemberProfile.member_code == "GNX-M002").first()
        t1 = db.query(TrainerProfile).filter(TrainerProfile.trainer_code == "GNX-T001").first()
        today = gym_today("Asia/Kolkata")
        for offset, st, rest in [(3, "verified", False), (2, "verified", True), (1, "assigned", False)]:
            db.add(
                DailyWorkout(
                    gym_id=1,
                    member_id=m2.id,
                    trainer_id=t1.id,
                    workout_date=today - timedelta(days=offset),
                    title=f"Test Day -{offset}",
                    is_rest_day=rest,
                    status=st,
                )
            )
        db.commit()
        streaks_m2 = calculate_streaks(db, m2, today=today)
        db.commit()
        assert streaks_m2["total_present"] == 1
        assert streaks_m2["total_rest_days"] == 1
        assert streaks_m2["total_leave"] == 1
        assert streaks_m2["current_streak"] == 0
    finally:
        db.close()


def test_fitmind_onboarding_both_approval_and_progress_intelligence(client):
    tc, _ = client
    member1_token = _login(tc, "member1@gymnex.com")["access_token"]
    trainer1_token = _login(tc, "trainer@gymnex.com")["access_token"]

    # Member submits/updates onboarding and auto-generates FITMIND plan (draft_trainer_review)
    onboard = tc.post(
        "/api/v1/member/onboarding",
        json={
            "age": 27,
            "gender": "Male",
            "height_cm": 175,
            "weight_kg": 77,
            "waist_cm": 86,
            "primary_goal": "Muscle Gain",
            "experience_level": "Intermediate",
            "sleep_hours": 7.5,
            "daily_activity_level": "Moderate",
            "diet_preference": "Vegetarian",
            "food_budget": "Moderate",
            "preferred_workout_time": "Morning",
            "days_per_week": 5,
            "session_duration_minutes": 60,
            "injuries_or_limitations": "Mild knee discomfort",
            "progress_photo_consent": True,
            "auto_generate_plan": True,
        },
        headers=_auth_header(member1_token),
    )
    assert onboard.status_code == 200
    plan = onboard.json()["generated_plan"]
    assert plan["status"] == "draft_trainer_review"
    assert plan["diet_plan"]["diet_preference"] == "Vegetarian"

    # Member cannot accept plan before trainer approves (Both-Approval enforcement)
    premature = tc.post(
        f"/api/v1/member/fitmind/plans/{plan['id']}/respond",
        json={"accept": True},
        headers=_auth_header(member1_token),
    )
    assert premature.status_code == 400

    # Trainer reviews and approves -> pending_member_acceptance
    tr_rev = tc.post(
        f"/api/v1/trainer/fitmind/plans/{plan['id']}/review",
        json={
            "approve": True,
            "protein_target_g": 145,
            "trainer_notes": "Keep leg press range controlled",
        },
        headers=_auth_header(trainer1_token),
    )
    assert tr_rev.status_code == 200
    assert tr_rev.json()["status"] == "pending_member_acceptance"
    assert tr_rev.json()["protein_target_g"] == 145

    # Member accepts -> active
    mem_acc = tc.post(
        f"/api/v1/member/fitmind/plans/{plan['id']}/respond",
        json={"accept": True},
        headers=_auth_header(member1_token),
    )
    assert mem_acc.status_code == 200
    assert mem_acc.json()["status"] == "active"

    # Trainer runs FITMIND progress intelligence
    rep = tc.post("/api/v1/trainer/fitmind/clients/1/analyze-progress", headers=_auth_header(trainer1_token))
    assert rep.status_code == 200
    assert rep.json()["status_label"] in {
        "progress_steady",
        "attendance_inconsistent",
        "performance_improved",
        "plan_review_recommended",
    }


def test_schedule_slot_booking_capacity_and_qr_checkin_checkout(client):
    tc, _ = client
    owner_token = _login(tc, "owner@gymnex.com")["access_token"]
    member1_token = _login(tc, "member1@gymnex.com")["access_token"]
    member2_token = _login(tc, "member2@gymnex.com")["access_token"]
    today_str = gym_today("Asia/Kolkata").isoformat()

    # Owner creates a 1-capacity slot to verify transactional capacity limit
    slot_res = tc.post(
        "/api/v1/owner/schedule/slots",
        json={
            "label": "10:00 AM Express Slot",
            "start_time": "10:00",
            "end_time": "11:00",
            "max_capacity": 1,
            "slot_type": "general",
        },
        headers=_auth_header(owner_token),
    )
    assert slot_res.status_code == 201
    slot_id = slot_res.json()["id"]

    # Member 1 books slot -> succeeds
    b1 = tc.post(
        "/api/v1/member/schedule/bookings",
        json={"slot_id": slot_id, "booking_date": today_str},
        headers=_auth_header(member1_token),
    )
    assert b1.status_code == 201

    # Member 2 tries same full slot -> rejected (409 Conflict)
    b2 = tc.post(
        "/api/v1/member/schedule/bookings",
        json={"slot_id": slot_id, "booking_date": today_str},
        headers=_auth_header(member2_token),
    )
    assert b2.status_code == 409

    # Member 1 checks in via QR -> occupancy = 1
    bad_qr = tc.post(
        "/api/v1/member/checkin",
        json={"qr_code": "WRONG-QR", "method": "qr_scan"},
        headers=_auth_header(member1_token),
    )
    assert bad_qr.status_code == 400

    ci = tc.post(
        "/api/v1/member/checkin",
        json={"qr_code": "GYMNEX-GYM-1-CHECKIN", "method": "qr_scan"},
        headers=_auth_header(member1_token),
    )
    assert ci.status_code == 201
    assert ci.json()["visit_type"] == "booked"

    st1 = tc.get("/api/v1/member/checkin/status", headers=_auth_header(member1_token)).json()
    assert st1["is_checked_in"] is True
    assert st1["gym_current_occupancy"] == 1

    # Member 1 checks out -> occupancy drops to 0
    co = tc.post("/api/v1/member/checkout", headers=_auth_header(member1_token))
    assert co.status_code == 200
    st2 = tc.get("/api/v1/member/checkin/status", headers=_auth_header(member1_token)).json()
    assert st2["is_checked_in"] is False
    assert st2["gym_current_occupancy"] == 0


def test_upload_validation(client):
    tc, _ = client
    owner_token = _login(tc, "owner@gymnex.com")["access_token"]

    # Reject invalid spoofed PNG
    bad = tc.post(
        "/api/v1/uploads/media",
        data={"category": "qr"},
        files={"file": ("evil.png", b"not-a-real-png", "image/png")},
        headers=_auth_header(owner_token),
    )
    assert bad.status_code == 400

    # Accept real PNG header from generated demo QR
    qr_path = Path(get_settings().UPLOAD_DIR) / "qr" / "demo-gpay-qr.png"
    good = tc.post(
        "/api/v1/uploads/media",
        data={"category": "qr"},
        files={"file": ("qr.png", qr_path.read_bytes(), "image/png")},
        headers=_auth_header(owner_token),
    )
    assert good.status_code == 200
    assert good.json()["url"].startswith("/uploads/qr/")
