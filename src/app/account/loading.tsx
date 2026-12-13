import { Loading, SkeletonText } from '@/components/Skeleton';

export default function AccountLoading() {
  return (
    <Loading label="Loading your account">
      <span className="skeleton skeleton-title" />
      <SkeletonText lines={2} />
      <span className="skeleton skeleton-side" />
      <span className="skeleton skeleton-side" />
    </Loading>
  );
}
