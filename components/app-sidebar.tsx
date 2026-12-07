"use client";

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
import { AudioLines, CircleHelp, Clock3, Music2 } from "lucide-react";

export type AppSection = "tagger" | "history" | "about";

interface AppSidebarProps {
  activeSection: AppSection;
  onSectionChange: (section: AppSection) => void;
}

const navigation: { id: AppSection; label: string; icon: typeof Music2 }[] = [
  { id: "tagger", label: "Tag a file", icon: Music2 },
  { id: "history", label: "History", icon: Clock3 },
  { id: "about", label: "About & privacy", icon: CircleHelp },
];

/** Displays the app's primary navigation. */
export function AppSidebar({ activeSection, onSectionChange }: AppSidebarProps) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-5 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <AudioLines className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-sm font-semibold">tagger</p>
            <p className="text-xs text-muted-foreground">music, in tune</p>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigation.map(({ id, label, icon: Icon }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton
                    isActive={activeSection === id}
                    onClick={() => onSectionChange(id)}
                    tooltip={label}
                    className="group-data-[collapsible=icon]:mx-auto mb-1"
                  >
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-4 py-3 group-data-[collapsible=icon]:px-2">
        <p className="text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">Your music stays yours.</p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
