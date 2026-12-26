from datetime import timedelta
from sqlalchemy.orm import Session

from app.core.constants import REWARD_MILESTONES, RewardStatus
from app.models.attendance import MemberReward
from app.models.profiles import MemberProfile
from app.services.notification_service import create_notification
from app.utils.time import utc_now


def evaluate_streak_rewards(db: Session, member: MemberProfile, current_streak: int) -> list[MemberReward]:
    newly_awarded: list[MemberReward] = []
    existing_milestones = {
        row.milestone_days
        for row in db.query(MemberReward.milestone_days)
        .filter(MemberReward.member_id == member.id)
        .all()
    }

    now = utc_now()
    for milestone in REWARD_MILESTONES:
        days = milestone["milestone_days"]
        if current_streak >= days and days not in existing_milestones:
            expires_at = now + timedelta(days=milestone["expiry_days"]) if milestone["expiry_days"] else None
            reward = MemberReward(
                gym_id=member.gym_id,
                member_id=member.id,
                milestone_days=days,
                title=milestone["title"],
                reward_type=milestone["reward_type"],
                reward_value=milestone["reward_value"],
                status=RewardStatus.AVAILABLE.value,
                generated_at=now,
                expires_at=expires_at,
            )
            db.add(reward)
            existing_milestones.add(days)
            newly_awarded.append(reward)

            create_notification(
                db=db,
                user_id=member.user_id,
                title=f"Reward Unlocked: {milestone['title']}!",
                message=f"You hit a {days}-day streak and earned: {milestone['reward_value']}.",
                category="reward",
                link="/member/rewards",
                gym_id=member.gym_id,
            )

    return newly_awarded
