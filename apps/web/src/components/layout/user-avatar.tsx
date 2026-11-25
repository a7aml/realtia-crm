import { Avatar, AvatarFallback } from "@/components/ui/avatar";

/** Initials avatar (no photos yet). */
export function UserAvatar({
  firstName,
  lastName,
}: {
  firstName: string;
  lastName: string;
}) {
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  return (
    <Avatar>
      <AvatarFallback className="bg-primary-soft text-xs font-medium text-primary">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}
