import Image from "next/image";

export default function VeldronDBMark({ size }: { size: number }) {
  return <Image src="/veldrondb.svg" width={size} height={size} alt="" />;
}
