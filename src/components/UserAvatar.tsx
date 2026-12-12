// ═══════════════════════════════════════════════════════════════════
// Avatar du compte connecté (menu compte, feuille « Plus », profil).
// Photo ou emoji s'il y en a un ; sinon initiales sur une teinte tirée de
// l'id du compte, donc stable quand le nom change (mig. 270, lot 2).
// ═══════════════════════════════════════════════════════════════════
import MemberAvatar from '@/components/organization/MemberAvatar';
import { useAuth } from '@/modules/auth/AuthContext';

interface UserAvatarProps {
  size?: number;
  className?: string;
}

const UserAvatar = ({ size = 32, className }: UserAvatarProps) => {
  const { user } = useAuth();
  return (
    <MemberAvatar avatar={user?.avatar} name={user?.name} colorKey={user?.id} size={size} className={className} />
  );
};

export default UserAvatar;
