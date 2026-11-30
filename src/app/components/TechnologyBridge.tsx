import Image from "next/image";
import { BrandBridge, type BridgeBrand } from "./motion-brew/brand-bridge";
import styles from "./TechnologyBridge.module.css";

export type TechnologyBrand = {
  id: string;
  name: string;
  icon: string;
};

export function TechnologyBridge({
  technologies,
  accent = "#FF781E",
  logoDirectory = "https://cdn.jsdelivr.net/gh/gilbarbara/logos@master/logos",
  particles = 18,
}: {
  technologies: readonly TechnologyBrand[];
  logoDirectory?: string;
  accent?: string;
  particles?: number;
}) {
  const brands: BridgeBrand[] = technologies.map(({ id, name, icon }) => ({
    id,
    name,
    colors: [accent, "#53627D"],
    logo: <Image className={styles.logo} src={`${logoDirectory}/${icon}.svg`} alt="" width={27} height={25} unoptimized />,
  }));

  return (
    <BrandBridge
      brands={brands}
      defaultConnected={["nextjs", "tailwindcss"]}
      autoplay={false}
      hub={<Image className={styles.hub} src="/sparklab-mark-192.png" alt="SparkLab" width={44} height={44} unoptimized />}
      title={null}
      description="Tap or select a technology to connect or disconnect it."
      particles={particles}
      speed={0.65}
      className={styles.panel + " og:border og:border-[#e9ded1] og:bg-[#fffaf3] og:shadow-[0_2px_4px_#58352508,0_22px_58px_-34px_#58352566]"}
    />
  );
}
