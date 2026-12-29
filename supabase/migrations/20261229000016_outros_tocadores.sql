-- Links de Deezer, Apple Music e Tidal, além de Spotify e YouTube.
alter table public.songs drop constraint songs_media_check;
alter table public.songs add constraint songs_media_check check (
  (source = 'spotify' and kind in ('track', 'album', 'playlist', 'artist', 'episode', 'show') and media_id ~ '^[0-9A-Za-z]{10,40}$')
  or (source = 'youtube' and kind in ('video', 'playlist') and media_id ~ '^[0-9A-Za-z_-]{11,64}$')
  or (source = 'deezer' and kind in ('track', 'album', 'playlist') and media_id ~ '^[0-9]{1,20}$')
  -- País e código: "br.1440857781" ou "br.pl.f4d1...".
  or (source = 'apple' and kind in ('track', 'album', 'playlist') and media_id ~ '^[a-z]{2}[.]([0-9]{1,20}|pl[.][0-9A-Za-z-]{5,80})$')
  or (source = 'tidal' and kind in ('track', 'album', 'playlist', 'video') and media_id ~ '^([0-9]{1,20}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$'));
