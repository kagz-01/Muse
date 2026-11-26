import { Aperture, ArrowRight, Globe, Users } from "lucide-react";

export type CommunityRoom = {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  coverImage: string;
};

type Props = {
  room: CommunityRoom;
};

export default function CommunityRoomCard({ room }: Props) {
  return (
    <article className="group relative h-[420px] w-80 flex-shrink-0 overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] shadow-2xl transition-all duration-700 hover:-translate-y-2 hover:border-indigo-500/40">
      <div className="absolute inset-0 transition-transform duration-1000 group-hover:scale-110">
        <img
          src={room.coverImage}
          className="h-full w-full object-cover opacity-60 transition-opacity duration-700 group-hover:opacity-80"
          alt={room.name}
        />
        <div className="room-image-overlay absolute inset-0" />
      </div>

      <div className="relative z-10 flex h-full flex-col p-8 sm:p-10">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-white shadow-xl backdrop-blur-md transition-all duration-500 group-hover:border-indigo-500 group-hover:bg-indigo-500">
            <Globe size={28} />
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-md">
            <Users size={16} className="text-indigo-400" />
            <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-widest text-white">
              {room.memberCount} Members
            </span>
          </div>
        </div>

        <div className="mt-auto">
          <div className="mb-4 flex items-center gap-2">
            <Aperture size={14} className="text-indigo-400" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
              Public Realm
            </span>
          </div>
          <h3 className="mb-4 text-3xl font-bold tracking-tight text-white transition-all duration-500 group-hover:text-indigo-400 sm:text-4xl">
            {room.name}
          </h3>
          <p className="mb-8 line-clamp-2 max-w-lg font-serif text-base italic leading-relaxed text-gray-300 transition-colors group-hover:text-white sm:mb-10 sm:text-lg">
            "{room.description}"
          </p>

          <div className="flex items-center justify-between border-t border-white/10 pt-6 sm:pt-8">
            <span className="text-[11px] font-bold uppercase tracking-widest text-gray-500">
              Curated Community
            </span>
            <button
              type="button"
              aria-label={`Explore ${room.name}`}
              className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white shadow-xl transition-all duration-500 group-hover:rotate-[-45deg] hover:bg-white hover:text-black"
            >
              <ArrowRight size={24} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
