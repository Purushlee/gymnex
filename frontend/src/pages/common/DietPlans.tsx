import React, { useCallback, useEffect, useState } from 'react';
import { Apple, Flame, Plus, Utensils } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { AIFitnessPlanItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { SearchBar } from '../../components/SearchBar';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';

interface MemberOption {
  id: number;
  member_id?: number;
  member_code: string;
  full_name: string;
}

const DEFAULT_MEALS = [
  { meal: 'Breakfast', items: '3 Egg Whites + 2 Multigrain Toast / Oats + 1 Banana', alternatives: '3 Idlis + Sambar + Curd', calories: 420 },
  { meal: 'Lunch', items: '150g Brown Rice / 2 Chapati + Dal + 120g Grilled Paneer or Chicken + Salad', alternatives: 'Quinoa Bowl + Mixed Veg', calories: 650 },
  { meal: 'Snacks', items: '1 Handful Roasted Almonds + Black Coffee / Buttermilk', alternatives: 'Sprouts Chaat + Green Tea', calories: 220 },
  { meal: 'Dinner', items: '2 Chapati + Stir-fried Vegetables + 150g Tofu / Fish', alternatives: 'Millet Khichdi + Raita', calories: 510 },
];

export const DietPlansPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const isOwner = user?.role === 'owner';

  const [plans, setPlans] = useState<AIFitnessPlanItem[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    member_id: '',
    title: 'Balanced High-Protein Nutrition Plan',
    goal_summary: 'Supports lean muscle recovery and sustained daily energy',
    diet_preference: 'Vegetarian',
    daily_calorie_target: 2000,
    protein_target_g: 130,
    carbs_target_g: 210,
    fats_target_g: 65,
    notes: '',
    meals: DEFAULT_MEALS,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const plansUrl = isOwner ? '/owner/diet-plans' : '/trainer/diet-plans';
      const membersUrl = isOwner ? '/owner/members' : '/trainer/clients';
      const [pData, mData] = await Promise.all([
        api.get<AIFitnessPlanItem[]>(plansUrl),
        api.get<MemberOption[]>(membersUrl),
      ]);
      setPlans(pData);
      setMembers(mData);
      if (mData.length > 0) {
        const firstId = mData[0].member_id ?? mData[0].id;
        setForm((prev) => (prev.member_id ? prev : { ...prev, member_id: String(firstId) }));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load diet plans');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMealChange = (idx: number, field: 'items' | 'alternatives' | 'calories', value: string) => {
    setForm((prev) => {
      const next = [...prev.meals];
      next[idx] = {
        ...next[idx],
        [field]: field === 'calories' ? Number(value) || 0 : value,
      };
      return { ...prev, meals: next };
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.member_id) return;
    setError(null);
    try {
      const url = isOwner ? '/owner/diet-plans' : '/trainer/diet-plans';
      await api.post(url, {
        ...form,
        member_id: Number(form.member_id),
      });
      setModalOpen(false);
      toast('Diet plan assigned to member');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create diet plan');
    }
  };

  const filtered = plans.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      (p.member_name || '').toLowerCase().includes(q) ||
      p.diet_plan.diet_preference.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Diet Plan Management"
        subtitle="Create and assign structured meal plans with Breakfast, Lunch, Dinner, Snacks, and macro targets."
        actions={
          <button
            type="button"
            disabled={members.length === 0}
            onClick={() => setModalOpen(true)}
            className="gnx-btn-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Create Diet Plan
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="gnx-card p-4">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by plan title, member name, or diet preference..."
        />
      </div>

      {loading ? (
        <LoadingState label="Loading diet plans..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No diet plans found"
          description="Create a structured nutrition plan or review FITMIND AI plans for your members."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((p) => (
            <div key={p.id} className="gnx-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Apple className="h-4 w-4 text-[#079B59]" />
                    <h3 className="text-base font-bold text-[#111827]">{p.title}</h3>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Member: <strong className="text-[#111827]">{p.member_name}</strong> ·{' '}
                    {p.diet_plan.diet_preference}
                  </p>
                </div>
                <span className="rounded-full bg-[#E4F7EC] px-2.5 py-0.5 text-xs font-bold text-[#063B2E]">
                  v{p.version}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-[12px] bg-[#F5F7FB] p-2.5">
                  <p className="font-bold text-[#111827] flex items-center justify-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-[#F59E0B]" />
                    {p.daily_calorie_target}
                  </p>
                  <p className="text-[10px] text-[#6B7280]">kcal</p>
                </div>
                <div className="rounded-[12px] bg-[#E4F7EC] p-2.5">
                  <p className="font-bold text-[#079B59]">{p.protein_target_g}g</p>
                  <p className="text-[10px] text-[#063B2E]">Protein</p>
                </div>
                <div className="rounded-[12px] bg-[#FEF3C7] p-2.5">
                  <p className="font-bold text-[#B45309]">{p.carbs_target_g}g</p>
                  <p className="text-[10px] text-[#B45309]">Carbs</p>
                </div>
                <div className="rounded-[12px] bg-[#EFF6FF] p-2.5">
                  <p className="font-bold text-[#2563EB]">{p.fats_target_g}g</p>
                  <p className="text-[10px] text-[#2563EB]">Fats</p>
                </div>
              </div>

              <div className="space-y-2">
                {p.diet_plan.meals.map((m) => (
                  <div key={m.meal} className="rounded-[12px] border border-[#E5EAF0] bg-[#F5F7FB]/60 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#111827] flex items-center gap-1.5">
                        <Utensils className="h-3 w-3 text-[#079B59]" />
                        {m.meal}
                      </span>
                      {(m as { calories?: number }).calories ? (
                        <span className="text-[11px] font-semibold text-[#079B59]">
                          {(m as { calories?: number }).calories} kcal
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[#374151]">{m.items}</p>
                    {m.alternatives && (
                      <p className="mt-0.5 text-[#6B7280] italic">Alt: {m.alternatives}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create & Assign Diet Plan"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Assign to Member *</label>
              <select
                required
                value={form.member_id}
                onChange={(e) => setForm({ ...form, member_id: e.target.value })}
                className="gnx-input mt-1"
              >
                {members.map((m) => {
                  const mid = m.member_id ?? m.id;
                  return (
                    <option key={mid} value={mid}>
                      {m.full_name} ({m.member_code})
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Diet Preference</label>
              <select
                value={form.diet_preference}
                onChange={(e) => setForm({ ...form, diet_preference: e.target.value })}
                className="gnx-input mt-1"
              >
                <option value="Vegetarian">Vegetarian</option>
                <option value="Eggetarian">Eggetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
                <option value="Vegan">Vegan</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Plan Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Calories</label>
              <input
                type="number"
                min={800}
                value={form.daily_calorie_target}
                onChange={(e) => setForm({ ...form, daily_calorie_target: Number(e.target.value) })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Protein (g)</label>
              <input
                type="number"
                min={20}
                value={form.protein_target_g}
                onChange={(e) => setForm({ ...form, protein_target_g: Number(e.target.value) })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Carbs (g)</label>
              <input
                type="number"
                min={20}
                value={form.carbs_target_g}
                onChange={(e) => setForm({ ...form, carbs_target_g: Number(e.target.value) })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Fats (g)</label>
              <input
                type="number"
                min={10}
                value={form.fats_target_g}
                onChange={(e) => setForm({ ...form, fats_target_g: Number(e.target.value) })}
                className="gnx-input mt-1"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-[#E5EAF0] pt-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">Meals Breakdown</p>
            {form.meals.map((meal, idx) => (
              <div key={meal.meal} className="rounded-[12px] border border-[#E5EAF0] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#111827]">{meal.meal}</span>
                  <input
                    type="number"
                    min={0}
                    placeholder="kcal"
                    value={meal.calories}
                    onChange={(e) => handleMealChange(idx, 'calories', e.target.value)}
                    className="gnx-input w-24 py-1 text-xs"
                  />
                </div>
                <input
                  required
                  placeholder="Food items & quantity..."
                  value={meal.items}
                  onChange={(e) => handleMealChange(idx, 'items', e.target.value)}
                  className="gnx-input py-1.5 text-xs"
                />
                <input
                  placeholder="Optional alternative..."
                  value={meal.alternatives}
                  onChange={(e) => handleMealChange(idx, 'alternatives', e.target.value)}
                  className="gnx-input py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Assign Diet Plan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
