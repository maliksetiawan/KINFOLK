import Image from "next/image";
import type { Member } from "@/data/kinfolk-data";
import { cn } from "@/lib/format";

interface MemberPhotoProps {
  member: Member;
  sizes?: string;
  className?: string;
}

/**
 * Foto portrait anggota (harus di dalam wadah `relative` dengan ukuran tetap).
 * Jika ada `avatarFocus`, foto diposisikan agar wajah tetap terlihat saat di-crop.
 */
export default function MemberPhoto({
  member,
  sizes = "(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw",
  className,
}: MemberPhotoProps) {
  const focus = member.avatarFocus;

  return (
    <Image
      src={member.avatar}
      alt={`Foto ${member.name}`}
      fill
      sizes={sizes}
      className={cn("object-cover transition duration-500", className)}
      style={{ objectPosition: focus ? `${focus.x}% ${focus.y}%` : "50% 30%" }}
    />
  );
}
