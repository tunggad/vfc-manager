import { notFound } from "next/navigation";

/** Unknown paths inside a locale show the translated not-found page. */
export default function CatchAll() {
  notFound();
}
