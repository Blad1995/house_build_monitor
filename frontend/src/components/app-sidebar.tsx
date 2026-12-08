"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileTextIcon,
  LayoutDashboardIcon,
  SofaIcon,
  TruckIcon,
} from "lucide-react";

import { ApiHealthStatus } from "@/components/ApiHealthStatus";
import { ModeToggle } from "@/components/mode-toggle";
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
  SidebarRail,
} from "@/components/ui/sidebar";

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="truncate text-sm font-semibold">House build monitor</span>
          <ModeToggle />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Application</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/" />}
                  isActive={pathname === "/"}
                  tooltip="Dashboard"
                >
                  <LayoutDashboardIcon />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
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
        <ApiHealthStatus />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}