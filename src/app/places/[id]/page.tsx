import { Suspense } from "react";
import { Loading } from "@/components/layout/Screen";
import { PlaceSummary } from "./PlaceSummary";

type Props = { params: Promise<{ id: string }> };

async function Detail({ params }: Props) {
  const { id } = await params;
  return <PlaceSummary id={id} />;
}

export default function Page({ params }: Props) {
  return <Suspense fallback={<Loading />}><Detail params={params} /></Suspense>;
}
