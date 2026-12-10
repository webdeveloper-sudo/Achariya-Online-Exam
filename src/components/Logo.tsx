import Image from "next/image";
import { LOGO_SRC } from "@/lib/logo";

/** The Achariya logo. `size` is its width and height in pixels. */
export default function Logo({ size, alt = "", className = "" }: { size: number; alt?: string; className?: string }) {
  return (
    <Image
      src={LOGO_SRC}
      alt={alt}
      width={size}
      height={size}
      loading="eager"
      className={`shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
