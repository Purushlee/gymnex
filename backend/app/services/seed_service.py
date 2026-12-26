import struct
import zlib
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.constants import (
    AttendanceStatus,
    PaymentStatus,
    SubscriptionStatus,
    TrainerClientStatus,
    UserRole,
    WorkoutStatus,
)
from app.core.security import hash_password
from app.models.attendance import AttendanceLog
from app.models.fitmind import AIFitnessPlan, FitnessAssessment
from app.models.membership import MembershipPlan, Payment, Subscription
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.scheduling import GymCapacitySetting, GymTimeSlot
from app.models.user import GymSettings, Notification, User
from app.models.verification import FitnessMeasurement
from app.models.workout import (
    DailyWorkout,
    Exercise,
    WorkoutExercise,
    WorkoutSet,
    WorkoutTemplate,
    WorkoutTemplateExercise,
)
from app.services.attendance_service import calculate_streaks
from app.services.fitmind_service import generate_fitmind_plan
from app.utils.time import gym_today, utc_now


def _generate_demo_qr_png(output_path: Path) -> None:
    """Create a deterministic scannable-style QR PNG placeholder without external dependencies."""
    if output_path.exists():
        return
    output_path.parent.mkdir(parents=True, exist_ok=True)
    size = 210
    cells = 21
    scale = size // cells

    def is_dark(r: int, c: int) -> bool:
        # Finder patterns at 3 corners
        for fr, fc in ((0, 0), (0, cells - 7), (cells - 7, 0)):
            if fr <= r < fr + 7 and fc <= c < fc + 7:
                dr, dc = r - fr, c - fc
                if dr in (0, 6) or dc in (0, 6):
                    return True
                if 2 <= dr <= 4 and 2 <= dc <= 4:
                    return True
                return False
        if r == 6 or c == 6:
            return (r + c) % 2 == 0
        # Deterministic pseudo-data matrix
        return ((r * 31 + c * 17 + r * c) % 5) in (0, 2)

    raw_rows = bytearray()
    for y in range(size):
        raw_rows.append(0)  # PNG filter type 0
        r = min(y // scale, cells - 1)
        for x in range(size):
            c = min(x // scale, cells - 1)
            val = 15 if is_dark(r, c) else 255
            raw_rows.extend((val, val, val))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack("!I", len(data))
            + tag
            + data
            + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), 9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    output_path.write_bytes(png)


DEFAULT_EXERCISES = [
    {
        "name": "Barbell Bench Press",
        "muscle_group": "Chest",
        "equipment": "Barbell & Flat Bench",
        "difficulty": "Intermediate",
        "instructions": "Lie flat with feet planted, retract shoulder blades, lower bar to mid-chest with control, and press up smoothly.",
        "default_sets": 3,
        "default_reps": 10,
        "default_rest_seconds": 90,
    },
    {
        "name": "Incline Dumbbell Press",
        "muscle_group": "Chest",
        "equipment": "Dumbbells & Incline Bench",
        "difficulty": "Beginner",
        "instructions": "Set bench to 30 degrees. Lower dumbbells beside upper chest and drive up without locking elbows.",
        "default_sets": 3,
        "default_reps": 12,
        "default_rest_seconds": 60,
    },
    {
        "name": "Lat Pulldown",
        "muscle_group": "Back",
        "equipment": "Cable Machine",
        "difficulty": "Beginner",
        "instructions": "Grip bar wider than shoulders, pull elbows down toward ribs while keeping chest proud.",
        "default_sets": 3,
        "default_reps": 12,
        "default_rest_seconds": 60,
    },
    {
        "name": "Seated Cable Row",
        "muscle_group": "Back",
        "equipment": "Cable Row Machine",
        "difficulty": "Beginner",
        "instructions": "Keep torso upright, pull handle toward lower abdomen, squeeze shoulder blades together for 1 second.",
        "default_sets": 3,
        "default_reps": 12,
        "default_rest_seconds": 60,
    },
    {
        "name": "Dumbbell Bicep Curl",
        "muscle_group": "Biceps",
        "equipment": "Dumbbells",
        "difficulty": "Beginner",
        "instructions": "Pin elbows at your sides, curl dumbbells up with palms facing forward, lower slowly without swinging.",
        "default_sets": 3,
        "default_reps": 12,
        "default_rest_seconds": 45,
    },
    {
        "name": "Cable Triceps Pushdown",
        "muscle_group": "Triceps",
        "equipment": "Cable Machine",
        "difficulty": "Beginner",
        "instructions": "Keep upper arms tucked to ribs, extend elbows fully downward and control the return.",
        "default_sets": 3,
        "default_reps": 12,
        "default_rest_seconds": 60,
    },
    {
        "name": "Dumbbell Overhead Shoulder Press",
        "muscle_group": "Shoulders",
        "equipment": "Dumbbells",
        "difficulty": "Intermediate",
        "instructions": "Brace core, press dumbbells overhead until arms are straight without arching lower back.",
        "default_sets": 3,
        "default_reps": 10,
        "default_rest_seconds": 75,
    },
    {
        "name": "Barbell Back Squat",
        "muscle_group": "Legs",
        "equipment": "Squat Rack & Barbell",
        "difficulty": "Intermediate",
        "instructions": "Brace core, sit hips back and down until thighs are parallel, drive through mid-foot to stand.",
        "default_sets": 4,
        "default_reps": 8,
        "default_rest_seconds": 120,
    },
    {
        "name": "Goblet Squat",
        "muscle_group": "Legs",
        "equipment": "Dumbbell or Kettlebell",
        "difficulty": "Beginner",
        "instructions": "Hold weight close to chest, squat deep with knees tracking over toes, keep chest upright.",
        "default_sets": 3,
        "default_reps": 12,
        "default_rest_seconds": 60,
    },
    {
        "name": "Forearm Plank",
        "muscle_group": "Core",
        "equipment": "Bodyweight / Mat",
        "difficulty": "Beginner",
        "instructions": "Keep body in a straight line from head to heels, brace abs and glutes for 45 seconds per set.",
        "default_sets": 3,
        "default_reps": 45,
        "default_rest_seconds": 45,
    },
]


def seed_demo_data(db: Session) -> dict[str, str]:
    settings = get_settings()
    qr_file = Path(settings.UPLOAD_DIR) / "qr" / "demo-gpay-qr.png"
    _generate_demo_qr_png(qr_file)

    gym_id = settings.DEFAULT_GYM_ID
    today = gym_today(settings.TIMEZONE)
    now = utc_now()
    demo_pw_hash = hash_password(settings.DEMO_SEED_PASSWORD)

    # 1. Gym Settings
    gym = db.query(GymSettings).filter(GymSettings.id == gym_id).first()
    if not gym:
        gym = GymSettings(
            id=gym_id,
            gym_name=settings.DEFAULT_GYM_NAME,
            address="42 MG Road, Indiranagar, Bengaluru 560038",
            contact_number="+91 98765 00001",
            email="contact@gymnex.com",
            upi_id=settings.DEFAULT_GYM_UPI_ID,
            gpay_qr_url="/uploads/qr/demo-gpay-qr.png",
            timezone=settings.TIMEZONE,
            allow_trainer_contact_to_member=True,
            payment_instructions="Scan the GPay QR or pay to the UPI ID, then submit your 12-digit UTR number for owner verification.",
        )
        db.add(gym)
        db.flush()

    # 2. Users (Owner, 2 Trainers, 2 Members)
    def get_or_create_user(email: str, full_name: str, phone: str, role: UserRole) -> User:
        u = db.query(User).filter(User.email == email).first()
        if not u:
            u = User(
                gym_id=gym_id,
                email=email,
                full_name=full_name,
                phone=phone,
                password_hash=demo_pw_hash,
                role=role.value,
                is_active=True,
            )
            db.add(u)
            db.flush()
        return u

    owner_user = get_or_create_user("owner@gymnex.com", "Vikram Raj", "9876500001", UserRole.OWNER)
    trainer1_user = get_or_create_user("trainer@gymnex.com", "Rahul Sharma", "9876511101", UserRole.TRAINER)
    trainer2_user = get_or_create_user("trainer2@gymnex.com", "Priya Nair", "9876511102", UserRole.TRAINER)
    member1_user = get_or_create_user("member1@gymnex.com", "Arjun Kumar", "9876543210", UserRole.MEMBER)
    member2_user = get_or_create_user("member2@gymnex.com", "Sneha Verma", "9876543211", UserRole.MEMBER)

    # Profiles
    def get_or_create_trainer(user: User, code: str, spec: str, exp: int, desc: str) -> TrainerProfile:
        tp = db.query(TrainerProfile).filter(TrainerProfile.user_id == user.id).first()
        if not tp:
            tp = TrainerProfile(
                gym_id=gym_id,
                user_id=user.id,
                trainer_code=code,
                specialization=spec,
                experience_years=exp,
                description=desc,
            )
            db.add(tp)
            db.flush()
        return tp

    trainer1 = get_or_create_trainer(
        trainer1_user,
        "GNX-T001",
        "Strength & Hypertrophy",
        6,
        "Certified strength coach focused on progressive overload, compound lifts, and body recomposition.",
    )
    trainer2 = get_or_create_trainer(
        trainer2_user,
        "GNX-T002",
        "Fat Loss & Functional Conditioning",
        4,
        "Functional training and metabolic conditioning specialist helping busy professionals stay consistent.",
    )

    def get_or_create_member(user: User, code: str, goal: str, gender: str, ht: Decimal, wt: Decimal) -> MemberProfile:
        mp = db.query(MemberProfile).filter(MemberProfile.user_id == user.id).first()
        if not mp:
            mp = MemberProfile(
                gym_id=gym_id,
                user_id=user.id,
                member_code=code,
                fitness_goal=goal,
                gender=gender,
                height_cm=ht,
                weight_kg=wt,
            )
            db.add(mp)
            db.flush()
        return mp

    member1 = get_or_create_member(
        member1_user, "GNX-M001", "Weight Loss", "Male", Decimal("175.0"), Decimal("78.5")
    )
    member2 = get_or_create_member(
        member2_user, "GNX-M002", "Lean Muscle Gain", "Female", Decimal("164.0"), Decimal("58.0")
    )

    # 3. Membership Plans
    plan_specs = [
        ("Monthly", 30, Decimal("1000.00"), "Full gym floor access and workout tracking for 30 days.", "Gym Floor Access\nLocker Facility\nStreak Rewards"),
        ("Quarterly", 90, Decimal("2500.00"), "Best starter value for 90-day body transformation.", "Gym Floor Access\nTrainer Matching\nProgress Analytics"),
        ("Annual", 365, Decimal("8000.00"), "Full year transformation membership with best savings.", "All-Access Gym\nPriority Trainer Support\nFree Assessment"),
    ]
    plans: dict[str, MembershipPlan] = {}
    for name, days, amt, desc, benefits in plan_specs:
        plan = db.query(MembershipPlan).filter(MembershipPlan.gym_id == gym_id, MembershipPlan.name == name).first()
        if not plan:
            plan = MembershipPlan(
                gym_id=gym_id,
                name=name,
                duration_days=days,
                amount=amt,
                description=desc,
                benefits=benefits,
                is_active=True,
            )
            db.add(plan)
            db.flush()
        plans[name] = plan

    # 4. Sample Payments & Subscription
    p1 = db.query(Payment).filter(Payment.utr_number == "UTR20260001001").first()
    if not p1:
        monthly = plans["Monthly"]
        p1 = Payment(
            gym_id=gym_id,
            member_id=member1.id,
            plan_id=monthly.id,
            plan_name_snapshot=monthly.name,
            duration_days_snapshot=monthly.duration_days,
            amount=monthly.amount,
            utr_number="UTR20260001001",
            payment_method="GPAY_UPI",
            status=PaymentStatus.APPROVED.value,
            receipt_number=f"GNX-RCP-{today.year}-00001",
            submitted_at=now - timedelta(days=20),
            reviewed_at=now - timedelta(days=20),
            reviewed_by_user_id=owner_user.id,
            notes="Verified initial monthly fee",
        )
        db.add(p1)
        db.flush()

        sub1 = Subscription(
            gym_id=gym_id,
            member_id=member1.id,
            plan_id=monthly.id,
            plan_name_snapshot=monthly.name,
            duration_days_snapshot=monthly.duration_days,
            amount_snapshot=monthly.amount,
            start_date=today - timedelta(days=10),
            end_date=today + timedelta(days=20),
            status=SubscriptionStatus.ACTIVE.value,
            payment_id=p1.id,
            notes="Initial active subscription",
        )
        db.add(sub1)

    p2 = db.query(Payment).filter(Payment.utr_number == "UTR20260001002").first()
    if not p2:
        quarterly = plans["Quarterly"]
        p2 = Payment(
            gym_id=gym_id,
            member_id=member2.id,
            plan_id=quarterly.id,
            plan_name_snapshot=quarterly.name,
            duration_days_snapshot=quarterly.duration_days,
            amount=quarterly.amount,
            utr_number="UTR20260001002",
            payment_method="GPAY_UPI",
            status=PaymentStatus.PENDING.value,
            submitted_at=now - timedelta(hours=3),
            notes="Paid via GPay at reception",
        )
        db.add(p2)

    # 5. Global Default Exercises
    exercises_by_name: dict[str, Exercise] = {}
    for ex_data in DEFAULT_EXERCISES:
        ex = (
            db.query(Exercise)
            .filter(Exercise.gym_id == gym_id, Exercise.name == ex_data["name"], Exercise.is_global.is_(True))
            .first()
        )
        if not ex:
            ex = Exercise(
                gym_id=gym_id,
                is_global=True,
                created_by_user_id=owner_user.id,
                **ex_data,
            )
            db.add(ex)
            db.flush()
        exercises_by_name[ex.name] = ex

    # 6. Trainer-Client Relationships
    tc1 = (
        db.query(TrainerClient)
        .filter(TrainerClient.trainer_id == trainer1.id, TrainerClient.member_id == member1.id)
        .first()
    )
    if not tc1:
        tc1 = TrainerClient(
            gym_id=gym_id,
            trainer_id=trainer1.id,
            member_id=member1.id,
            status=TrainerClientStatus.ACCEPTED.value,
            request_message="Looking for structured fat-loss strength workouts.",
            responded_at=now - timedelta(days=30),
        )
        db.add(tc1)

    tc2 = (
        db.query(TrainerClient)
        .filter(TrainerClient.trainer_id == trainer1.id, TrainerClient.member_id == member2.id)
        .first()
    )
    if not tc2:
        tc2 = TrainerClient(
            gym_id=gym_id,
            trainer_id=trainer1.id,
            member_id=member2.id,
            status=TrainerClientStatus.PENDING.value,
            request_message="Hi Rahul, I want to start a 4-day lean muscle split.",
        )
        db.add(tc2)

    # 7. Workout Template for Trainer 1
    tpl = (
        db.query(WorkoutTemplate)
        .filter(WorkoutTemplate.trainer_id == trainer1.id, WorkoutTemplate.title == "Push Day Foundation")
        .first()
    )
    if not tpl:
        tpl = WorkoutTemplate(
            gym_id=gym_id,
            trainer_id=trainer1.id,
            title="Push Day Foundation",
            description="Chest, shoulders, and triceps compound-first template.",
            target_muscle_group="Chest & Triceps",
        )
        db.add(tpl)
        db.flush()
        for idx, name in enumerate(["Barbell Bench Press", "Incline Dumbbell Press", "Cable Triceps Pushdown"]):
            ex = exercises_by_name[name]
            db.add(
                WorkoutTemplateExercise(
                    template_id=tpl.id,
                    exercise_id=ex.id,
                    order_index=idx,
                    sets=ex.default_sets,
                    reps=ex.default_reps,
                    rest_seconds=ex.default_rest_seconds,
                    instructions=ex.instructions,
                )
            )

    # 8. 29 Consecutive Present Days + Today's Workout for Member 1 (for 30-day reward test!)
    bench = exercises_by_name["Barbell Bench Press"]
    incline = exercises_by_name["Incline Dumbbell Press"]
    pushdown = exercises_by_name["Cable Triceps Pushdown"]
    squat = exercises_by_name["Goblet Squat"]

    for offset in range(29, 0, -1):
        w_date = today - timedelta(days=offset)
        existing_dw = (
            db.query(DailyWorkout)
            .filter(DailyWorkout.member_id == member1.id, DailyWorkout.workout_date == w_date)
            .first()
        )
        if not existing_dw:
            ex_source = bench if offset % 2 == 0 else squat
            dw = DailyWorkout(
                gym_id=gym_id,
                member_id=member1.id,
                trainer_id=trainer1.id,
                workout_date=w_date,
                title=f"Day {30 - offset} Conditioning & Strength",
                is_rest_day=False,
                status=WorkoutStatus.VERIFIED.value,
                verification_status="verified",
                verified_at=now - timedelta(days=offset),
                completed_at=now - timedelta(days=offset),
            )
            db.add(dw)
            db.flush()

            we = WorkoutExercise(
                daily_workout_id=dw.id,
                exercise_id=ex_source.id,
                exercise_name_snapshot=ex_source.name,
                muscle_group_snapshot=ex_source.muscle_group,
                equipment_snapshot=ex_source.equipment,
                difficulty_snapshot=ex_source.difficulty,
                instructions_snapshot=ex_source.instructions,
                order_index=0,
                target_sets=3,
                target_reps=12,
                rest_seconds=60,
                is_completed=True,
            )
            db.add(we)
            db.flush()
            for s_num in range(1, 4):
                db.add(
                    WorkoutSet(
                        workout_exercise_id=we.id,
                        set_number=s_num,
                        target_reps=12,
                        actual_reps=12,
                        is_completed=True,
                        completed_at=now - timedelta(days=offset),
                    )
                )

            existing_att = (
                db.query(AttendanceLog)
                .filter(AttendanceLog.member_id == member1.id, AttendanceLog.attendance_date == w_date)
                .first()
            )
            if not existing_att:
                db.add(
                    AttendanceLog(
                        gym_id=gym_id,
                        member_id=member1.id,
                        attendance_date=w_date,
                        status=AttendanceStatus.PRESENT.value,
                        daily_workout_id=dw.id,
                    )
                )

    db.flush()
    # Calculate streaks to auto-award 7-day milestone on the 29-day history (idempotent)
    calculate_streaks(db, member1, today=today)

    # Assign Today's Workout for Member 1 (incomplete so demo user can finish & hit 30-day reward!)
    today_dw = (
        db.query(DailyWorkout)
        .filter(DailyWorkout.member_id == member1.id, DailyWorkout.workout_date == today)
        .first()
    )
    if not today_dw:
        today_dw = DailyWorkout(
            gym_id=gym_id,
            member_id=member1.id,
            trainer_id=trainer1.id,
            workout_date=today,
            title="Today's Chest & Triceps Blast",
            notes="Complete all sets to hit your 30-day streak milestone!",
            is_rest_day=False,
            status=WorkoutStatus.ASSIGNED.value,
        )
        db.add(today_dw)
        db.flush()

        for idx, ex_source in enumerate([bench, incline, pushdown]):
            we = WorkoutExercise(
                daily_workout_id=today_dw.id,
                exercise_id=ex_source.id,
                exercise_name_snapshot=ex_source.name,
                muscle_group_snapshot=ex_source.muscle_group,
                equipment_snapshot=ex_source.equipment,
                difficulty_snapshot=ex_source.difficulty,
                instructions_snapshot=ex_source.instructions,
                order_index=idx,
                target_sets=3,
                target_reps=12,
                rest_seconds=60,
                is_completed=False,
            )
            db.add(we)
            db.flush()
            for s_num in range(1, 4):
                db.add(
                    WorkoutSet(
                        workout_exercise_id=we.id,
                        set_number=s_num,
                        target_reps=12,
                        is_completed=False,
                    )
                )

    # 9. Onboarding Assessment, Measurements & FITMIND AI Draft Plan for Member 1
    assess1 = db.query(FitnessAssessment).filter(FitnessAssessment.member_id == member1.id).first()
    if not assess1:
        assess1 = FitnessAssessment(
            gym_id=gym_id,
            member_id=member1.id,
            is_completed=True,
            completed_at=now - timedelta(days=29),
            age=26,
            gender="Male",
            height_cm=Decimal("175.0"),
            weight_kg=Decimal("78.5"),
            waist_cm=Decimal("88.0"),
            chest_cm=Decimal("98.0"),
            hips_cm=Decimal("96.0"),
            primary_goal="Fat Loss",
            experience_level="Beginner",
            sleep_hours=Decimal("7.0"),
            daily_activity_level="Moderate",
            work_routine="Software Engineer (Desk Job)",
            diet_preference="Non-Vegetarian",
            allergies="None",
            food_preferences="South Indian home food (Idli, Dosa, Rice, Chicken, Eggs)",
            food_budget="Moderate",
            preferred_workout_time="Morning",
            days_per_week=5,
            session_duration_minutes=60,
            injuries_or_limitations="Mild lower-back tightness",
            progress_photo_consent=True,
        )
        db.add(assess1)
        db.flush()

        db.add(
            FitnessMeasurement(
                gym_id=gym_id,
                member_id=member1.id,
                recorded_by_user_id=trainer1_user.id,
                recorded_date=today - timedelta(days=28),
                weight_kg=Decimal("80.0"),
                waist_cm=Decimal("90.5"),
                chest_cm=Decimal("97.5"),
                notes="Initial Day-1 gym intake measurement",
            )
        )
        db.add(
            FitnessMeasurement(
                gym_id=gym_id,
                member_id=member1.id,
                recorded_by_user_id=trainer1_user.id,
                recorded_date=today - timedelta(days=7),
                weight_kg=Decimal("78.5"),
                waist_cm=Decimal("88.0"),
                chest_cm=Decimal("98.0"),
                notes="3-week check-in: 1.5 kg fat loss, waist down 2.5 cm",
            )
        )
        db.flush()

    if db.query(AIFitnessPlan).filter(AIFitnessPlan.member_id == member1.id).count() == 0:
        generate_fitmind_plan(db, member1, assess1)

    # 10. Gym Capacity & Time Slots (Phase 4)
    cap = db.query(GymCapacitySetting).filter(GymCapacitySetting.gym_id == gym_id).first()
    if not cap:
        db.add(
            GymCapacitySetting(
                gym_id=gym_id,
                default_slot_capacity=50,
                opening_time="05:30",
                closing_time="22:00",
                allow_unscheduled_visits=True,
                checkin_qr_code="GYMNEX-GYM-1-CHECKIN",
            )
        )

    if db.query(GymTimeSlot).filter(GymTimeSlot.gym_id == gym_id).count() == 0:
        default_slots = [
            ("06:00 AM - 07:00 AM", "06:00", "07:00", 50, "general", None),
            ("07:00 AM - 08:00 AM", "07:00", "08:00", 50, "general", None),
            ("08:00 AM - 09:00 AM", "08:00", "09:00", 40, "general", None),
            ("05:00 PM - 06:00 PM", "17:00", "18:00", 45, "general", None),
            ("06:00 PM - 07:00 PM", "18:00", "19:00", 50, "general", None),
            ("07:00 PM - 08:00 PM", "19:00", "20:00", 50, "personal_training", trainer1.id),
        ]
        for label, st, et, max_c, stype, tid in default_slots:
            db.add(
                GymTimeSlot(
                    gym_id=gym_id,
                    label=label,
                    start_time=st,
                    end_time=et,
                    max_capacity=max_c,
                    slot_type=stype,
                    trainer_id=tid,
                    is_active=True,
                )
            )

    # Welcome notification for owner if none exists
    if db.query(Notification).filter(Notification.user_id == owner_user.id).count() == 0:
        db.add(
            Notification(
                gym_id=gym_id,
                user_id=owner_user.id,
                title="Pending Payment Verification",
                message="Sneha Verma (GNX-M002) submitted UTR20260001002 for Quarterly plan (₹2,500).",
                category="payment",
                link="/owner/payments",
            )
        )

    db.commit()
    return {
        "gym": gym.gym_name,
        "owner": "owner@gymnex.com",
        "trainer": "trainer@gymnex.com",
        "trainer2": "trainer2@gymnex.com",
        "member1": "member1@gymnex.com",
        "member2": "member2@gymnex.com",
    }
