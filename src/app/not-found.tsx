import Link from "next/link";

export default function NotFound() {
  return (
    <div className="pt-[68px] md:pt-[76px]">
      <div className="shell flex min-h-[70vh] flex-col justify-center py-24">
        <p className="meta">Error 404</p>
        <h1 className="display mt-6 max-w-2xl text-[2.2rem] leading-[1.05] text-paper md:text-[3.4rem]">
          This plate is not in the archive.
        </h1>
        <p className="mt-6 max-w-md text-[14px] leading-[1.85] text-ash">
          The page may have been moved, or the plate was withdrawn from the series.
        </p>
        <Link href="/" className="ink-link meta mt-10 inline-block">
          Return to the index
        </Link>
      </div>
    </div>
  );
}
