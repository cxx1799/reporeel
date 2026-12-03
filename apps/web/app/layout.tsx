import type { ReactNode } from "react";
import "./globals.css";
export const metadata = { title: "RepoReel — Repo to Video", description: "有依据的技术项目讲解视频" };
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
