import { Loading, SkeletonCards, SkeletonText } from '@/components/Skeleton';

export default function SearchLoading() {
  return (
    <Loading label="Loading search results">
      <span className="skeleton skeleton-title" />
      <span className="skeleton skeleton-bar" />
      <SkeletonText lines={1} narrow />
      <SkeletonCards />
    </Loading>
  );
}
