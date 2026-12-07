"use client";

import { signOut } from "next-auth/react";
import Link from "next/link";
import { Bell, ExternalLink, LogOut, ShieldCheck } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PortalMobileSidebar } from "./sidebar";

interface PortalTopBarProps {
  avisosNaoLidos?: number;
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
    role: string;
  };
}

function getInitials(name?: string | null, email?: string | null): string {
  if (name) {
    return name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }
  if (email) return email[0]?.toUpperCase() ?? "U";
  return "U";
}

export function PortalTopBar({ user, avisosNaoLidos = 0 }: PortalTopBarProps) {
  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b border-pili-mist bg-pili-white px-4 lg:px-6">
      <PortalMobileSidebar avisosNaoLidos={avisosNaoLidos} />

      <div className="flex-1" />

      {/* Sino sempre visível: no celular o menu fica fechado. */}
      <Link
        href="/portal/avisos"
        className="relative inline-flex size-10 items-center justify-center rounded-lg text-pili-concrete transition-colors hover:bg-pili-mist/50 hover:text-pili-black"
        aria-label={
          avisosNaoLidos > 0
            ? `Avisos: ${avisosNaoLidos} não lido(s)`
            : "Avisos"
        }
      >
        <Bell className="size-5" />
        {avisosNaoLidos > 0 && (
          <span className="absolute right-1 top-1 min-w-4 rounded-full bg-pili-safety px-1 text-center text-[10px] font-semibold leading-4 text-pili-white">
            {avisosNaoLidos > 99 ? "99+" : avisosNaoLidos}
          </span>
        )}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="gap-2 px-2">
            <Avatar size="sm">
              {user.image && (
                <AvatarImage src={user.image} alt={user.name ?? "Avatar"} />
              )}
              <AvatarFallback className="bg-pili-steel text-pili-white text-xs">
                {getInitials(user.name, user.email)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-sm font-medium sm:inline-block">
              {user.name ?? user.email}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col gap-1">
              {user.name && (
                <p className="text-sm font-medium">{user.name}</p>
              )}
              {user.email && (
                <p className="text-xs text-pili-concrete">{user.email}</p>
              )}
              <p className="text-xs text-pili-concrete uppercase">{user.role}</p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/" target="_blank" className="cursor-pointer">
              <ExternalLink className="mr-2 size-4" />
              Ir para o site
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/admin" className="cursor-pointer">
              <ShieldCheck className="mr-2 size-4" />
              Painel administrativo
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="cursor-pointer text-pili-danger"
            onClick={() => signOut({ callbackUrl: "/portal/login" })}
          >
            <LogOut className="mr-2 size-4" />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
