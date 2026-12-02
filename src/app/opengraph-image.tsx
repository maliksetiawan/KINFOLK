import { communityProfile } from "@/data/kinfolk-data";
import { ogContentType, ogSize, renderHomeOg } from "@/lib/og";

export const alt = "KINFOLK — keluarga yang kita pilih sendiri";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return renderHomeOg(communityProfile.tagline);
}
