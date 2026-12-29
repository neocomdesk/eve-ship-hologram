# Logo banners are drawn as the client sets them

- A hull's banners are drawn from its SOF6 `bannerSets` (the old `banners` list on a hull that is not SOF6) with the
  engine's `fx/banner.fx` and the textures and parameters of `generic.black`'s `bannerShader`; the geometry is
  `EveBannerSet::CreateBannerGeometry`'s.
- Only the alliance and corporation logos are drawn. The client (`evegraphics/CosmeticsLoader` for ships,
  `logoLoader` for structures) never names a picture for a hull's vertical or horizontal banners, so the game shows
  nothing there.
- Without an ID the logo is not drawn and casts no light: the client gives the banner `res:/texture/global/black.dds`
  when the ship wears no emblem, and black adds nothing.
- The pictures are read from `images.evetech.net` in the page, never built or hosted.
- A banner's light takes the logo's average colour and fills only the room the hull's own point lights leave.
