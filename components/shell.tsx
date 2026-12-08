"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { ChatScreen } from "@/components/chat-screen";
import { writeDeskSheet } from "@/components/desk-state";
import { PlacesBar, PlacesRail } from "@/components/places-nav";
import { ShellOpenProvider } from "@/components/shell-context";
import { Sidebar } from "@/components/sidebar";
import { chatsRailAction, coversChat } from "@/lib/places";

export { useOpenSidebar } from "@/components/shell-context";

const NARROW = "(max-width: 767px)";

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatsUnfolded, setChatsUnfolded] = useState(true);
  const chatRef = useRef<HTMLElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const covered = coversChat(pathname);
  const chatsPanelOpen = !covered && chatsUnfolded;

  useLayoutEffect(() => {
    if (covered) {
      writeDeskSheet(false);
      return;
    }
    const node = returnFocus.current;
    returnFocus.current = null;
    if (node?.isConnected) node.focus({ preventScroll: true });
  }, [covered]);

  function rememberChatFocus(event: React.FocusEvent<HTMLElement>) {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    const previous = event.target;
    if (previous instanceof HTMLElement && previous !== event.currentTarget) {
      returnFocus.current = previous;
    }
  }

  function onChats() {
    const narrow = window.matchMedia(NARROW).matches;
    const action = chatsRailAction({
      onChats: !covered,
      panelOpen: narrow ? sidebarOpen : chatsPanelOpen,
      openPanelWhenEntering: !narrow,
    });
    if (narrow) {
      setSidebarOpen(action.panelOpen);
      if (action.panelOpen) writeDeskSheet(false);
    } else setChatsUnfolded(action.panelOpen);
    if (action.navigate) router.push("/");
  }

  return (
    <ShellOpenProvider open={() => setSidebarOpen(true)}>
      <div className="flex h-full min-h-0 flex-col bg-background pt-[env(safe-area-inset-top)] text-foreground md:flex-row md:pb-[env(safe-area-inset-bottom)]">
        <PlacesRail onChats={onChats} onDeskSheet={(open) => open && setSidebarOpen(false)} chatsExpanded={chatsPanelOpen} />
        <Sidebar open={sidebarOpen} panelOpen={chatsPanelOpen} onClose={() => setSidebarOpen(false)} />
        {sidebarOpen ? (
          <button
            type="button"
            aria-label="Close navigation"
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <section
            ref={chatRef}
            aria-label="Chat"
            aria-hidden={covered || undefined}
            inert={covered ? true : undefined}
            onBlur={rememberChatFocus}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
          >
            <ChatScreen />
          </section>
          <div
            className="absolute inset-0 z-20 flex min-h-0 flex-col overflow-hidden bg-background"
            hidden={!covered ? true : undefined}
          >
            {children}
          </div>
        </div>
        <PlacesBar onChats={onChats} onDeskSheet={(open) => open && setSidebarOpen(false)} chatsExpanded={sidebarOpen} />
      </div>
    </ShellOpenProvider>
  );
}
