import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { Density, Orbits, Stack } from "@/components/brand/illustrations";
import { WaveField } from "@/components/brand/wave-field";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-12">
          <LoginForm />
        </div>
      </section>

      {/*
        Brand panel: a bento of generated illustrations on a 1px grid.
        Always dark, in both color schemes.
      */}
      <section className="hidden border-l border-line bg-white/10 text-white [--panel:#0b0a10] lg:grid lg:grid-rows-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-px">
        <div className="relative overflow-hidden bg-[#0b0a10]">
          <WaveField className="absolute inset-0 size-full" />
        </div>
        <div className="grid grid-cols-3 gap-px">
          <Tile><Orbits animated className="size-full" /></Tile>
          <Tile><Stack animated className="size-full" /></Tile>
          <Tile><Density animated className="size-full" /></Tile>
        </div>
      </section>
    </main>
  );
}

function Tile({ children }: { children: React.ReactNode }) {
  return <div className="grid place-items-center bg-[#0b0a10] p-6 xl:p-10">{children}</div>;
}
