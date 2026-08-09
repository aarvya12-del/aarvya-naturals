type Props = {
  heading: string;
  children: React.ReactNode;
};

export default function PolicySection({ heading, children }: Props) {
  return (
    <section>
      <h2 className="text-xl font-bold text-[#0B3C8C]">{heading}</h2>
      <div className="mt-3 space-y-3 text-gray-700 leading-7">
        {children}
      </div>
    </section>
  );
}
