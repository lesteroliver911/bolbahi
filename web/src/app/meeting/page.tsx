"use client";
import { Suspense } from "react";
import { MeetingScreen } from "./MeetingScreen";

export default function MeetingPage() {
  return (
    <Suspense fallback={null}>
      <MeetingScreen />
    </Suspense>
  );
}
