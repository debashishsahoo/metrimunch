import { useNavigation } from 'react-router';

/** A thin bar along the top while the next page's code or data is loading. */
export function NavigationProgress() {
  const navigation = useNavigation();
  if (navigation.state === 'idle') return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-beetroot/20"
    >
      <div className="h-full w-1/3 animate-[progress_1s_ease-in-out_infinite] bg-beetroot motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  );
}
