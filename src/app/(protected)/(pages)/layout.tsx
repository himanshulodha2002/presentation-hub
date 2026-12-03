import { getRecentProjects } from "@/actions/project";
import { onAuthenticateUser } from "@/actions/user";
import { sanitizeUserForClient } from "@/lib/server-security";
import AppSidebar from "@/components/global/app-sidebar";
import UpperInfoBar from "@/components/global/upper-info-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { redirect } from "next/navigation";
import React from "react";

type Props = {
    children: React.ReactNode;
};

const Layout = async ({ children }: Props) => {
    const recentProjects = await getRecentProjects();

    const checkUser = await onAuthenticateUser();

    if (!checkUser.user) {
        redirect("/sign-in");
    }
    const safeUser = sanitizeUserForClient(checkUser.user);

    return (
        <SidebarProvider>
            <AppSidebar
                user={safeUser}
                recentProjects={recentProjects.data || []}
            />
            <SidebarInset>
                <UpperInfoBar user={safeUser} />
                <div className="p-4">{children}</div>
            </SidebarInset>
        </SidebarProvider>
    );
};

export default Layout;