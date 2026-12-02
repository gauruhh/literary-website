import { notFound } from "next/navigation";

/** Unknown paths inside a valid locale render the localised not-found page. */
export default function CatchAllPage() {
  notFound();
}
