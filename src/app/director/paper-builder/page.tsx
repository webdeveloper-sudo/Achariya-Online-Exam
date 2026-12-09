"use client";

import PaperBuilder from "@/components/paper/PaperBuilder";
import { AudienceTabs, useAudienceTab } from "@/components/director/Audience";

export default function PaperBuilderPage() {
  // Teachers / Students tab: the paper is saved for the selected audience.
  const [tab, setTab] = useAudienceTab();
  return (
    <>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 print:hidden">
        <AudienceTabs value={tab} onChange={setTab} />
        <p className="text-[11px] text-gray-500 mt-2">
          Papers made here are saved for <b>{tab}</b> and listed under the {tab === "students" ? "Students" : "Teachers"} tab of your assessments.
        </p>
      </div>
      <PaperBuilder panel="director" audience={tab} onAudienceLoaded={setTab} />
    </>
  );
}
