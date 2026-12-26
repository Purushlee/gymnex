from enum import Enum


class UserRole(str, Enum):
    OWNER = "owner"
    TRAINER = "trainer"
    MEMBER = "member"


class PaymentStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class SubscriptionStatus(str, Enum):
    ACTIVE = "active"
    EXPIRED = "expired"
    PENDING = "pending"
    CANCELLED = "cancelled"


class TrainerClientStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    DISCONNECTED = "disconnected"


class WorkoutStatus(str, Enum):
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    PENDING_VERIFICATION = "pending_verification"
    CORRECTION_NEEDED = "correction_needed"
    VERIFIED = "verified"
    COMPLETED = "completed"


class VerificationAction(str, Enum):
    CONFIRM = "confirm"
    REQUEST_CORRECTION = "request_correction"
    MARK_INCOMPLETE = "mark_incomplete"


class AttendanceStatus(str, Enum):
    PRESENT = "present"
    CHECKED_IN = "checked_in"
    WORKOUT_COMPLETED = "workout_completed"
    PENDING_VERIFICATION = "pending_verification"
    LEAVE = "leave"
    REST_DAY = "rest_day"
    NO_SHOW = "no_show"
    UNSCHEDULED = "unscheduled"
    UNSCHEDULED_VISIT = "unscheduled_visit"


class RewardStatus(str, Enum):
    AVAILABLE = "available"
    REDEEMED = "redeemed"
    EXPIRED = "expired"


class AIPlanStatus(str, Enum):
    DRAFT_TRAINER_REVIEW = "draft_trainer_review"
    PENDING_MEMBER_ACCEPTANCE = "pending_member_acceptance"
    ACTIVE = "active"
    SUPERSEDED = "superseded"
    REJECTED = "rejected"


class BookingStatus(str, Enum):
    BOOKED = "booked"
    CHECKED_IN = "checked_in"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


DEFAULT_MUSCLE_GROUPS = [
    "Chest",
    "Back",
    "Biceps",
    "Triceps",
    "Shoulders",
    "Legs",
    "Core",
]

REWARD_MILESTONES = [
    {
        "milestone_days": 7,
        "title": "7-Day Consistency Streak",
        "reward_type": "achievement",
        "reward_value": "Bronze Consistency Badge",
        "expiry_days": None,
    },
    {
        "milestone_days": 30,
        "title": "30-Day Iron Dedication",
        "reward_type": "discount",
        "reward_value": "10% Renewal Discount or 500 Fit-Credits",
        "expiry_days": 90,
    },
    {
        "milestone_days": 60,
        "title": "60-Day Unstoppable Streak",
        "reward_type": "fit_credits",
        "reward_value": "1000 Fit-Credits",
        "expiry_days": 120,
    },
    {
        "milestone_days": 90,
        "title": "90-Day Elite Discipline",
        "reward_type": "discount",
        "reward_value": "20% Renewal Discount",
        "expiry_days": 180,
    },
]
