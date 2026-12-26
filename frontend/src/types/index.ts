export type UserRole = 'owner' | 'trainer' | 'member';

export interface User {
  id: number;
  gym_id: number;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  is_active: boolean;
}

export interface GymSettings {
  id: number;
  gym_name: string;
  logo_url?: string | null;
  address?: string | null;
  contact_number?: string | null;
  email?: string | null;
  upi_id?: string | null;
  gpay_qr_url?: string | null;
  timezone: string;
  allow_trainer_contact_to_member: boolean;
  payment_instructions?: string | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  is_read: boolean;
  link?: string | null;
  created_at: string;
}

export interface MembershipPlan {
  id: number;
  name: string;
  duration_days: number;
  amount: number | string;
  description?: string | null;
  benefits?: string | null;
  is_active: boolean;
  active_subscriptions_count?: number;
  created_at: string;
}

export interface WorkoutSetItem {
  id: number;
  set_number: number;
  target_reps: number;
  actual_reps?: number | null;
  weight_kg?: number | null;
  is_completed: boolean;
  completed_at?: string | null;
}

export interface WorkoutExerciseItem {
  id: number;
  exercise_id?: number | null;
  name: string;
  muscle_group: string;
  equipment?: string | null;
  difficulty?: string | null;
  instructions?: string | null;
  media_url?: string | null;
  thumbnail_url?: string | null;
  order_index: number;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  notes?: string | null;
  is_completed: boolean;
  verification_action?: string | null;
  verification_comment?: string | null;
  sets: WorkoutSetItem[];
}

export interface DailyWorkoutItem {
  id: number;
  member_id: number;
  trainer_id: number;
  trainer_name?: string | null;
  member_name?: string | null;
  workout_date: string;
  title: string;
  notes?: string | null;
  is_rest_day: boolean;
  status: 'assigned' | 'in_progress' | 'pending_verification' | 'correction_needed' | 'verified' | 'completed';
  verification_status?: string;
  self_reported_completed_at?: string | null;
  verified_at?: string | null;
  completed_at?: string | null;
  total_exercises: number;
  completed_exercises: number;
  total_sets: number;
  completed_sets: number;
  completion_percentage: number;
  verification?: {
    id: number;
    status: string;
    member_notes?: string | null;
    trainer_feedback?: string | null;
    submitted_at: string;
    reviewed_at?: string | null;
  } | null;
  exercises: WorkoutExerciseItem[];
}

export interface ExerciseItem {
  id: number;
  name: string;
  muscle_group: string;
  equipment?: string | null;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  instructions?: string | null;
  default_sets: number;
  default_reps: number;
  default_rest_seconds: number;
  media_url?: string | null;
  thumbnail_url?: string | null;
  is_global: boolean;
  created_by_user_id?: number | null;
  is_archived: boolean;
  can_edit: boolean;
  created_at: string;
}

export interface AIFitnessPlanItem {
  id: number;
  member_id: number;
  member_name?: string | null;
  trainer_id?: number | null;
  trainer_name?: string | null;
  version: number;
  status: 'draft_trainer_review' | 'pending_member_acceptance' | 'active' | 'superseded' | 'rejected';
  title: string;
  goal_summary?: string | null;
  daily_calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fats_target_g: number;
  workout_split: {
    day: string;
    focus: string;
    duration_minutes: number;
    is_rest_day: boolean;
    exercises: { name: string; sets: number; reps: string | number; rest: string }[];
  }[];
  diet_plan: {
    diet_preference: string;
    budget: string;
    allergies_noted: string;
    daily_calories: number;
    protein_target_g: number;
    meals: { meal: string; items: string; alternatives: string }[];
    disclaimer: string;
  };
  daily_routine: {
    preferred_workout_time: string;
    target_sleep_hours: number;
    hydration_liters: number;
    daily_steps_target: number;
  };
  progress_milestones: { week: number; target_weight_kg: number; focus: string }[];
  ai_reasoning?: string | null;
  trainer_notes?: string | null;
  trainer_reviewed_at?: string | null;
  member_accepted_at?: string | null;
  created_at: string;
}

export interface GymTimeSlotOccupancy {
  id: number;
  label: string;
  start_time: string;
  end_time: string;
  max_capacity: number;
  slot_type: string;
  trainer_name?: string | null;
  bookings_count: number;
  actual_checkins_count: number;
  current_occupancy: number;
  available_spots: number;
  expected_crowd: string;
  my_booking_id?: number | null;
  my_booking_status?: string | null;
}
