"use client";

import { useParams } from "next/navigation";
import GradingPanel from "@/components/paper/GradingPanel";

export default function PaperReviewPage() {
  const { participantId } = useParams<{ participantId: string }>();
  return <GradingPanel panel="recruitment" participantId={participantId} />;
}
