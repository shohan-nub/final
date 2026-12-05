"use client";

import { createContext, useContext, type ReactNode } from "react";
import { repositoryVisuals } from "@/lib/portfolio/local-content";
import type { Project } from "@/lib/portfolio/types";
import type { VisualOverrides } from "@/lib/portfolio/visual-slots";

const VisualAssets = createContext(repositoryVisuals);
const VisualAssetsReady = createContext(false);
const PublicProjects = createContext<Project[]>([]);
export const usePortfolioProjects = () => useContext(PublicProjects);

export function useVisualAssets() {
  return useContext(VisualAssets);
}

export function useVisualAssetsReady() {
  return useContext(VisualAssetsReady);
}

export default function VisualAssetsProvider({ children, initialProjects = [], initialVisuals = repositoryVisuals }: { children: ReactNode; initialProjects?: Project[]; initialVisuals?: VisualOverrides }) {
  return <PublicProjects.Provider value={initialProjects}><VisualAssetsReady.Provider value={true}><VisualAssets.Provider value={initialVisuals}>{children}</VisualAssets.Provider></VisualAssetsReady.Provider></PublicProjects.Provider>;
}
