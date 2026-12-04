import type { ShellItem } from "./SideNav";

export const NAV: ShellItem[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/about", label: "About", icon: "info" },
  { href: "/elections", label: "Elections", icon: "list" },
  { href: "/positions", label: "Positions", icon: "flag" },
  { href: "/candidates", label: "Candidates", icon: "users" },
  { href: "/schedule", label: "Schedule", icon: "calendar" },
  { href: "/guidelines", label: "How to vote", icon: "ballot" },
  { href: "/results", label: "Results", icon: "chart" },
  { href: "/help", label: "Help", icon: "help" },
];

export const STUDENT_NAV: ShellItem[] = [
  { href: "/student", label: "My elections", icon: "ballot" },
  { href: "/student/help", label: "Help", icon: "help" },
];
