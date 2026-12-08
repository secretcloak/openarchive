import type { Metadata } from 'next';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import { requireUser } from '@/lib/server/dal';
import { findUserById } from '@/lib/server/auth';
import { AVATAR_TYPES, BIO_MAX, DISPLAY_NAME_MAX } from '@/lib/server/profile';
import AvatarForm from './AvatarForm';
import ProfileForm from './ProfileForm';

export const metadata: Metadata = { title: 'Edit profile', robots: { index: false } };

/** Edit display name, bio and picture (FR-04). */
export default async function EditProfilePage() {
  const me = await requireUser();
  const u = (await findUserById(me.id))!;
  return (
    <div className="container narrow-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><Link href="/account">My account</Link></li><li aria-current="page">Profile</li></ol>
      </nav>
      <header className="page-head">
        <h1>Edit your profile</h1>
        <p>
          This is what other people see on <Link href={`/u/${u.username}`}>your public profile</Link> and next to your uploads.
          Your email address is never shown.
        </p>
      </header>
      <div className="profile-edit">
        <AvatarForm hasPicture={!!u.avatarSha256} accept={AVATAR_TYPES.join(',')}
          current={<Avatar user={u} size={96} label={u.avatarSha256 ? 'Your current picture' : 'No picture yet, your initials are shown'} />} />
        <ProfileForm displayName={u.displayName ?? ''} bio={u.bio ?? ''} username={u.username} bioMax={BIO_MAX} nameMax={DISPLAY_NAME_MAX} />
      </div>
    </div>
  );
}
