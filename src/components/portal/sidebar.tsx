"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Bell,
  LayoutDashboard,
  HardDrive,
  FileText,
  Menu,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const navItems = [
  { label: "Painel", href: "/portal", icon: LayoutDashboard },
  { label: "Equipamentos", href: "/portal/equipamentos", icon: HardDrive },
  { label: "Avisos", href: "/portal/avisos", icon: Bell },
  { label: "Documentos", href: "/portal/documentos", icon: FileText },
] as const;

function NavLink({
  item,
  isActive,
  contador = 0,
}: {
  item: (typeof navItems)[number];
  isActive: boolean;
  contador?: number;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
        isActive
          ? "bg-pili-safety/10 text-pili-safety"
          : "text-pili-concrete hover:text-pili-black hover:bg-pili-mist/50"
      )}
    >
      <Icon className="size-5 shrink-0" />
      {item.label}
      {contador > 0 && (
        <span className="ml-auto rounded-full bg-pili-safety px-2 py-0.5 text-xs font-semibold text-pili-white">
          {contador > 99 ? "99+" : contador}
        </span>
      )}
    </Link>
  );
}

/** Avisos em aberto ainda não lidos, para o número ao lado do menu. */
interface ContadoresProps {
  avisosNaoLidos?: number;
}

function SidebarNav({ avisosNaoLidos = 0 }: ContadoresProps) {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/portal") return pathname === "/portal";
    return pathname.startsWith(href);
  }

  return (
    <nav className="flex flex-col gap-1 px-3">
      {navItems.map((item) => (
        <NavLink
          key={item.href}
          item={item}
          isActive={isActive(item.href)}
          contador={item.href === "/portal/avisos" ? avisosNaoLidos : 0}
        />
      ))}
      <div className="my-4 border-t border-pili-mist" />
      <Link
        href="/"
        className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-pili-concrete transition-colors hover:text-pili-black"
      >
        <ExternalLink className="size-4 shrink-0" />
        Ir para o site
      </Link>
    </nav>
  );
}

export function PortalSidebar({ avisosNaoLidos = 0 }: ContadoresProps) {
  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-pili-mist bg-pili-white">
      <div className="flex h-20 items-center gap-3 px-6 border-b border-pili-mist">
        <Image
          src="/images/logo-pili.png"
          alt="PILI"
          width={120}
          height={40}
          className="h-10 w-auto"
        />
      </div>
      <div className="flex-1 overflow-y-auto py-4">
        <p className="mb-2 px-6 font-mono text-[10px] font-semibold uppercase tracking-widest text-pili-concrete">
          Portal do Cliente
        </p>
        <SidebarNav avisosNaoLidos={avisosNaoLidos} />
      </div>
    </aside>
  );
}

export function PortalMobileSidebar({ avisosNaoLidos = 0 }: ContadoresProps) {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/portal") return pathname === "/portal";
    return pathname.startsWith(href);
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden">
          <Menu className="size-5" />
          <span className="sr-only">Abrir menu</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 bg-pili-white p-0 border-none">
        <SheetHeader className="px-6 pt-4 pb-2 border-b border-pili-mist">
          <SheetTitle className="flex items-center gap-2">
            <Image
              src="/images/logo-pili.png"
              alt="PILI"
              width={100}
              height={33}
              className="h-8 w-auto"
            />
          </SheetTitle>
        </SheetHeader>
        <p className="mt-4 mb-2 px-6 font-mono text-[10px] font-semibold uppercase tracking-widest text-pili-concrete">
          Portal do Cliente
        </p>
        <nav className="flex flex-col gap-1 px-3 py-2">
          {navItems.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              isActive={isActive(item.href)}
              contador={item.href === "/portal/avisos" ? avisosNaoLidos : 0}
            />
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
