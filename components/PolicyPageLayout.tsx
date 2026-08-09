import Breadcrumb from "@/components/Breadcrumb";

type Props = {
  title: string;
  subtitle?: string;
  effectiveDate?: string;
  children: React.ReactNode;
};

export default function PolicyPageLayout({
  title,
  subtitle,
  effectiveDate,
  children,
}: Props) {
  return (
    <main className="min-h-screen bg-gray-50 pb-20">
      <div className="mx-auto max-w-4xl px-6 pt-8">
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: title }]} />

        <div className="mt-5">
          <h1 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">
            {title}
          </h1>

          {subtitle && (
            <p className="mt-2 text-gray-500">{subtitle}</p>
          )}

          {effectiveDate && (
            <p className="mt-2 text-sm text-gray-400">
              Effective Date: {effectiveDate}
            </p>
          )}
        </div>

        <div className="mt-8 space-y-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-10">
          {children}
        </div>
      </div>
    </main>
  );
}
