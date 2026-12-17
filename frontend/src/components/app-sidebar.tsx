"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDaysIcon,
  CameraIcon,
  FileTextIcon,
  HomeIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  WalletIcon,
  LogOutIcon,
  PencilRulerIcon,
  SofaIcon,
  TruckIcon,
} from "lucide-react";
import * as React from "react";

import { ApiHealthStatus } from "@/components/ApiHealthStatus";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { apiGet, logout, type SessionResponse } from "@/lib/api";

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = React.useState<SessionResponse | null>(null);
  const [logoutPending, setLogoutPending] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    apiGet<SessionResponse>("/auth/session")
      .then((data) => {
        if (!cancelled) {
          setSession(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSession(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    setLogoutPending(true);
    try {
      await logout();
      router.push("/login");
      router.refresh();
    } finally {
      setLogoutPending(false);
    }
  }

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="truncate text-sm font-semibold">
            House build monitor
          </span>
          <ModeToggle />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/" />}
                  isActive={pathname === "/"}
                  tooltip="House"
                >
                  <HomeIcon />
                  <span>House</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/dashboard" />}
                  isActive={
                    pathname === "/dashboard" ||
                    pathname.startsWith("/dashboard/")
                  }
                  tooltip="Dashboard"
                >
                  <LayoutDashboardIcon />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Money</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/invoices" />}
                  isActive={
                    pathname === "/invoices" ||
                    pathname.startsWith("/invoices/")
                  }
                  tooltip="Invoices"
                >
                  <FileTextIcon />
                  <span>Invoices</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/budget" />}
                  isActive={
                    pathname === "/budget" || pathname.startsWith("/budget/")
                  }
                  tooltip="Budget"
                >
                  <WalletIcon />
                  <span>Budget</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/mortgages" />}
                  isActive={
                    pathname === "/mortgages" ||
                    pathname.startsWith("/mortgages/")
                  }
                  tooltip="Mortgages"
                >
                  <LandmarkIcon />
                  <span>Mortgages</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Build</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/schedule" />}
                  isActive={
                    pathname === "/schedule" ||
                    pathname.startsWith("/schedule/")
                  }
                  tooltip="Schedule"
                >
                  <CalendarDaysIcon />
                  <span>Schedule</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/photos" />}
                  isActive={
                    pathname === "/photos" || pathname.startsWith("/photos/")
                  }
                  tooltip="Photos"
                >
                  <CameraIcon />
                  <span>Photos</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/plans" />}
                  isActive={
                    pathname === "/plans" || pathname.startsWith("/plans/")
                  }
                  tooltip="Plans"
                >
                  <PencilRulerIcon />
                  <span>Plans</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/equipment" />}
                  isActive={
                    pathname === "/equipment" ||
                    pathname.startsWith("/equipment/")
                  }
                  tooltip="Equipment"
                >
                  <SofaIcon />
                  <span>Equipment</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/suppliers" />}
                  isActive={pathname === "/suppliers"}
                  tooltip="Suppliers"
                >
                  <TruckIcon />
                  <span>Suppliers</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        {session?.required === true && session.username !== null ? (
          <div className="flex flex-col gap-2 px-2 pb-2">
            <p className="truncate px-2 text-xs text-muted-foreground">
              Signed in as{" "}
              <span className="font-medium text-foreground">
                {session.username}
              </span>
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-start"
              disabled={logoutPending}
              onClick={handleLogout}
            >
              <LogOutIcon data-icon="inline-start" />
              Log out
            </Button>
          </div>
        ) : null}
        <ApiHealthStatus />
      </SidebarFooter>
    </Sidebar>
  );
}
