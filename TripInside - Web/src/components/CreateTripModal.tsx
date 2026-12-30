import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { CurrencyCode, Trip } from "../types";
import { toUsd, uid } from "../lib/utils";

interface CreateTripModalProps {
  currency: CurrencyCode;
  authorName: string;
  onClose: () => void;
  onCreate: (trip: Trip) => void;
}

export function CreateTripModal({ currency, authorName, onClose, onCreate }: CreateTripModalProps) {
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("2027-03-10");
  const [endDate, setEndDate] = useState("2027-03-16");
  const [budget, setBudget] = useState(currency === "INR" ? "50000" : "1000");
  const [travelers, setTravelers] = useState(2);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    onCreate({
      id: uid("trip"),
      title: title.trim(),
      subtitle: "Custom multi-city itinerary",
      description: "",
      startDate,
      endDate: endDate < startDate ? startDate : endDate,
      budgetUsd: Math.max(100, toUsd(Number(budget) || 0, currency)),
      travelers: Math.max(1, travelers),
      style: "mixed",
      isPublic: false,
      authorName: authorName || "Traveler",
      likes: 0,
      coverGradient: "linear-gradient(135deg, #0B6E99 0%, #0F766E 100%)",
      coverLabel: "New Trip",
      cities: [],
      activities: [],
      comments: [],
      checklist: [],
      createdAt: now,
      updatedAt: now,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D2B]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Create a new trip"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F1D2B]">Create a new trip</h2>
            <p className="mt-0.5 text-xs text-[#4B6075]">
              Add cities, activities, and routes right after creating.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#4B6075] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-sm">
          <label className="block font-medium text-[#0F1D2B]">
            Trip title
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Kerala Backwaters & Hills"
              className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm focus:border-[#0B6E99] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="font-medium text-[#0F1D2B]">
              Start date
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-2.5 text-xs tabular-nums"
              />
            </label>
            <label className="font-medium text-[#0F1D2B]">
              End date
              <input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-2.5 text-xs tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="font-medium text-[#0F1D2B]">
              Budget ({currency})
              <input
                type="number"
                min={0}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </label>
            <label className="font-medium text-[#0F1D2B]">
              Travelers
              <input
                type="number"
                min={1}
                max={20}
                value={travelers}
                onChange={(e) => setTravelers(Number(e.target.value) || 1)}
                className="mt-1.5 block h-10 w-full rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#0F1D2B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#0B6E99] px-5 py-2 text-xs font-semibold text-white hover:bg-[#085476]"
            >
              Create trip
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
