from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.constants import TrainerClientStatus
from app.database.session import get_db
from app.dependencies.auth import get_current_member_profile, get_current_trainer_profile
from app.models.fitmind import AIFitnessPlan, FitnessAssessment, FitnessProgressReport
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.schemas.fitmind import (
    MemberPlanResponseRequest,
    OnboardingAssessmentRequest,
    TrainerPlanReviewRequest,
)
from app.services.fitmind_service import (
    analyze_client_progress,
    generate_fitmind_plan,
    member_respond_fitmind_plan,
    save_onboarding_assessment,
    serialize_fitmind_plan,
    trainer_review_fitmind_plan,
)

router = APIRouter(tags=["FITMIND & Onboarding"])


@router.get("/member/onboarding")
def get_member_onboarding(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    a = db.query(FitnessAssessment).filter(FitnessAssessment.member_id == member.id).first()
    if not a:
        return {"is_completed": False, "assessment": None}
    return {
        "is_completed": a.is_completed,
        "assessment": {
            "id": a.id,
            "age": a.age,
            "gender": a.gender,
            "date_of_birth": a.date_of_birth,
            "height_cm": float(a.height_cm) if a.height_cm is not None else None,
            "weight_kg": float(a.weight_kg) if a.weight_kg is not None else None,
            "waist_cm": float(a.waist_cm) if a.waist_cm is not None else None,
            "chest_cm": float(a.chest_cm) if a.chest_cm is not None else None,
            "hips_cm": float(a.hips_cm) if a.hips_cm is not None else None,
            "primary_goal": a.primary_goal,
            "experience_level": a.experience_level,
            "sleep_hours": float(a.sleep_hours) if a.sleep_hours is not None else None,
            "daily_activity_level": a.daily_activity_level,
            "work_routine": a.work_routine,
            "diet_preference": a.diet_preference,
            "allergies": a.allergies,
            "food_preferences": a.food_preferences,
            "food_budget": a.food_budget,
            "preferred_workout_time": a.preferred_workout_time,
            "days_per_week": a.days_per_week,
            "session_duration_minutes": a.session_duration_minutes,
            "injuries_or_limitations": a.injuries_or_limitations,
            "medical_notes": a.medical_notes,
            "progress_photo_consent": a.progress_photo_consent,
            "completed_at": a.completed_at,
        },
    }


@router.post("/member/onboarding")
def submit_member_onboarding(
    payload: OnboardingAssessmentRequest,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    assessment, plan = save_onboarding_assessment(db, member, payload)
    return {
        "message": "Fitness onboarding completed!",
        "is_completed": assessment.is_completed,
        "generated_plan": serialize_fitmind_plan(plan) if plan else None,
    }


@router.get("/member/fitmind/plans")
def member_list_fitmind_plans(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    plans = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.member_id == member.id)
        .order_by(AIFitnessPlan.version.desc())
        .all()
    )
    return [serialize_fitmind_plan(p) for p in plans]


@router.post("/member/fitmind/generate", status_code=status.HTTP_201_CREATED)
def member_generate_fitmind_plan(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    plan = generate_fitmind_plan(db, member)
    return serialize_fitmind_plan(plan)


@router.post("/member/fitmind/plans/{plan_id}/respond")
def member_respond_plan(
    plan_id: int,
    payload: MemberPlanResponseRequest,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    plan = member_respond_fitmind_plan(db, member, plan_id, payload)
    return serialize_fitmind_plan(plan)


@router.get("/trainer/fitmind/plans")
def trainer_list_fitmind_plans(
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    accepted_member_ids = [
        row[0]
        for row in db.query(TrainerClient.member_id)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .all()
    ]
    if not accepted_member_ids:
        return []
    plans = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.member_id.in_(accepted_member_ids))
        .order_by(AIFitnessPlan.created_at.desc())
        .all()
    )
    return [serialize_fitmind_plan(p) for p in plans]


@router.post("/trainer/fitmind/clients/{member_id}/generate", status_code=status.HTTP_201_CREATED)
def trainer_generate_client_plan(
    member_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    link = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not connected with this member")
    member = db.query(MemberProfile).options(joinedload(MemberProfile.user)).filter(MemberProfile.id == member_id).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")
    plan = generate_fitmind_plan(db, member)
    return serialize_fitmind_plan(plan)


@router.post("/trainer/fitmind/plans/{plan_id}/review")
def trainer_review_plan(
    plan_id: int,
    payload: TrainerPlanReviewRequest,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    plan = trainer_review_fitmind_plan(db, trainer, plan_id, payload)
    return serialize_fitmind_plan(plan)


@router.post("/trainer/fitmind/clients/{member_id}/analyze-progress")
def trainer_analyze_client_progress(
    member_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    link = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not connected with this member")
    member = db.query(MemberProfile).options(joinedload(MemberProfile.user)).filter(MemberProfile.id == member_id).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")
    report = analyze_client_progress(db, trainer, member)
    return {
        "id": report.id,
        "member_id": report.member_id,
        "report_date": report.report_date,
        "status_label": report.status_label,
        "summary": report.summary,
        "recommended_changes": report.recommended_changes,
        "trainer_acknowledged": report.trainer_acknowledged,
    }


@router.get("/trainer/fitmind/clients/{member_id}/reports")
def trainer_list_progress_reports(
    member_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    link = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not connected with this member")
    reports = (
        db.query(FitnessProgressReport)
        .filter(FitnessProgressReport.member_id == member_id)
        .order_by(FitnessProgressReport.created_at.desc())
        .limit(15)
        .all()
    )
    return [
        {
            "id": r.id,
            "report_date": r.report_date,
            "status_label": r.status_label,
            "summary": r.summary,
            "recommended_changes": r.recommended_changes,
            "trainer_acknowledged": r.trainer_acknowledged,
            "created_at": r.created_at,
        }
        for r in reports
    ]
