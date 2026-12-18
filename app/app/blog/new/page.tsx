import type { Metadata } from "next";
import { Canvas } from "./canvas";

export const metadata: Metadata = { title: "New post" };

/** The writing canvas: agents fill in the post while you edit it. */
export default function NewPostPage() {
  return <Canvas />;
}
