"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAccount } from "@/features/account/hooks/use-account";
import type { CurrentUser } from "@/features/auth/types";

/** A photo when there is one, otherwise initials. */
export function UserAvatar({
  firstName,
  lastName,
  photoUrl,
}: {
  firstName: string;
  lastName: string;
  photoUrl?: string | null;
}) {
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  return (
    <Avatar>
      {photoUrl && <AvatarImage src={photoUrl} alt="" />}
      <AvatarFallback className="bg-primary-soft text-xs font-medium text-primary">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}

/** The signed-in user's avatar; staff photos come from their account (account.md). */
export function CurrentUserAvatar({ user }: { user: CurrentUser }) {
  const isStaff = user.role === "ADMIN" || user.role === "AGENT";
  const account = useAccount(isStaff);
  return (
    <UserAvatar
      firstName={user.firstName}
      lastName={user.lastName}
      photoUrl={isStaff ? account.data?.avatarUrl : null}
    />
  );
}
