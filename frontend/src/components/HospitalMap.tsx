import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import type { Hospital } from '../api/types'

type Props = {
  personLat: number
  personLon: number
  hospital: Hospital
  alternates: Hospital[]
}

// A red "H" badge. Drawing it ourselves avoids the missing-marker-picture problem of Leaflet + Vite.
const hospitalIcon = L.divIcon({
  className: '',
  html: '<div style="background:#dc2626;color:#fff;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">H</div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
})

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(L.latLngBounds(points), { padding: [40, 40] })
  }, [map, points])
  return null
}

export default function HospitalMap({ personLat, personLon, hospital, alternates }: Props) {
  const hospitalPos: [number, number] = [hospital.latitude ?? 0, hospital.longitude ?? 0]
  const personPos: [number, number] = [personLat, personLon]
  const others = alternates.filter((a) => a.latitude !== undefined && a.longitude !== undefined)

  const points = useMemo<[number, number][]>(
    () => [
      [personLat, personLon],
      [hospital.latitude ?? 0, hospital.longitude ?? 0],
      ...others.map((a): [number, number] => [a.latitude ?? 0, a.longitude ?? 0]),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [personLat, personLon, hospital, alternates],
  )
  const line: [number, number][] = [personPos, hospitalPos]

  return (
    <MapContainer center={hospitalPos} zoom={13} scrollWheelZoom={false} className="h-72 w-full rounded-xl">
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds points={points} />
      <Polyline positions={line} pathOptions={{ color: '#dc2626', dashArray: '6 8', weight: 3 }} />
      <CircleMarker
        center={personPos}
        radius={9}
        pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}
      >
        <Popup>You are here</Popup>
      </CircleMarker>
      {others.map((a) => (
        <CircleMarker
          key={a.hospital_id}
          center={[a.latitude ?? 0, a.longitude ?? 0]}
          radius={7}
          pathOptions={{ color: '#6b7280', fillColor: '#9ca3af', fillOpacity: 0.9 }}
        >
          <Popup>
            {a.name} ({a.distance_km} km)
          </Popup>
        </CircleMarker>
      ))}
      <Marker position={hospitalPos} icon={hospitalIcon}>
        <Popup>
          <b>{hospital.name}</b>
          <br />
          about {hospital.distance_km} km (straight line)
        </Popup>
      </Marker>
    </MapContainer>
  )
}
