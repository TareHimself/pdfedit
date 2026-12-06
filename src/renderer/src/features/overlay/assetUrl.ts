import type { Asset, AssetId } from '@shared/types'

const urls = new Map<AssetId, string>()

export function assetUrl(assetId: AssetId, asset: Asset): string {
  let url = urls.get(assetId)
  if (!url) {
    url = URL.createObjectURL(new Blob([asset.bytes as BlobPart], { type: asset.mime }))
    urls.set(assetId, url)
  }
  return url
}
