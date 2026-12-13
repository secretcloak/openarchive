import { Loading, SkeletonCards, SkeletonText } from '@/components/Skeleton';

export default function TimelineLoading() {
  return (
    <Loading label="Loading archived copies">
      <span className="skeleton skeleton-title" />
      <SkeletonText lines={1} narrow />
      <span className="skeleton skeleton-side" />
      <SkeletonCards count={4} />
    </Loading>
  );
}
