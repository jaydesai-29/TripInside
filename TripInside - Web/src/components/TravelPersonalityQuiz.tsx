import { useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { DESTINATIONS } from "../data/destinations";
import type { DestinationTemplate, TripStyle } from "../types";

interface TravelPersonalityQuizProps {
  onPickDestination: (dest: DestinationTemplate) => void;
}

const QUESTIONS: Array<{ q: string; opts: Array<{ label: string; style: TripStyle }> }> = [
  {
    q: "Your ideal Saturday on a trip looks like…",
    opts: [
      { label: "Sunrise fort & hidden bazaar alleys", style: "cultural" },
      { label: "Slow café & regional tasting crawl", style: "food" },
      { label: "Mountain pass / scenic ridge hike", style: "adventure" },
      { label: "Zero alarms beside water or forest", style: "relaxed" },
    ],
  },
  {
    q: "What photo do you frame on your wall?",
    opts: [
      { label: "Centuries-old architecture & arches", style: "cultural" },
      { label: "Steaming local street dish closeup", style: "food" },
      { label: "Dramatic peaks, lakes & open skies", style: "nature" },
      { label: "Golden hour beach or balcony view", style: "relaxed" },
    ],
  },
  {
    q: "Pick your dream travel pace:",
    opts: [
      { label: "Story-rich: museums, walks & guides", style: "cultural" },
      { label: "Taste-led: 3 iconic eats per day", style: "food" },
      { label: "Active: trails, kayaks & early starts", style: "adventure" },
      { label: "Calm: max 2 gentle highlights / day", style: "relaxed" },
    ],
  },
];

const ARCHETYPE: Record<string, { title: string; desc: string }> = {
  cultural: { title: "Heritage Storyteller", desc: "You travel for timeless architecture, living history & layered local streets." },
  food: { title: "Slow Food Nomad", desc: "Every neighborhood is mapped by its markets, family kitchens & signature bites." },
  adventure: { title: "High-Altitude Seeker", desc: "Big horizons, crisp air & sunrise trailheads recharge you best." },
  nature: { title: "Wild Horizon Collector", desc: "Calm lakes, mountains & uncrowded landscapes beat noisy city centers." },
  relaxed: { title: "Coastal Unwinder", desc: "Soft light, unhurried mornings & zero itinerary rush define a great escape." },
};

export function TravelPersonalityQuiz({ onPickDestination }: TravelPersonalityQuizProps) {
  const [step, setStep] = useState(0);
  const [votes, setVotes] = useState<TripStyle[]>([]);

  const handleChoose = (style: TripStyle) => {
    const next = [...votes, style];
    setVotes(next);
    setStep((s) => s + 1);
  };

  if (step < QUESTIONS.length) {
    const current = QUESTIONS[step];
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Travel Personality Quiz • {step + 1} / {QUESTIONS.length}
        </span>
        <h3 className="mt-3 font-display text-xl font-bold text-[#0F1D2B]">{current.q}</h3>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {current.opts.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => handleChoose(opt.style)}
              className="cursor-pointer rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-4 py-3 text-left text-xs font-semibold text-[#0F1D2B] transition-colors hover:border-[#0B6E99] hover:bg-[#E6F3F8]"
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Tally top style
  const counts = new Map<TripStyle, number>();
  votes.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const topStyle = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "cultural";
  const profile = ARCHETYPE[topStyle] ?? ARCHETYPE.cultural;
  const recs = DESTINATIONS.filter((d) => d.tags.includes(topStyle)).slice(0, 4);

  return (
    <div className="space-y-4 rounded-2xl border border-[#0B6E99]/30 bg-gradient-to-br from-[#E6F3F8] to-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#0B6E99] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
            Your Traveler Archetype
          </span>
          <h3 className="mt-2 font-display text-2xl font-bold text-[#0F1D2B]">{profile.title}</h3>
          <p className="mt-1 max-w-xl text-xs text-[#4B6075]">{profile.desc}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setStep(0);
            setVotes([]);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F1D2B] hover:bg-[#F7F9FB]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Retake Quiz
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {recs.map((dest) => (
          <button
            key={dest.id}
            type="button"
            onClick={() => onPickDestination(dest)}
            className="cursor-pointer rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-left transition-[border-color,box-shadow,transform] hover:border-[#0B6E99] hover:shadow-sm"
          >
            <p className="font-display text-sm font-bold text-[#0F1D2B]">{dest.name}</p>
            <p className="text-[11px] text-[#4B6075]">{dest.country} • {dest.bestSeason}</p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#085476]">Open Insider Guide →</p>
          </button>
        ))}
      </div>
    </div>
  );
}
