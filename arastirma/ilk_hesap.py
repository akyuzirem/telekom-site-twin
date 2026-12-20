"""First look: with the grid gone and no generator, how long until a telecom cabin passes a temperature limit?
Real hourly air temperature (NOAA ISD-lite 2024); cabin parameters are the telekom-site-twin 'kirsal' template."""
import gzip, io, math, urllib.request
import numpy as np

ISD = "https://noaa-isd-pds.s3.amazonaws.com/isd-lite/data/2024/{}-99999-2024.gz"

C = 600_000.0            # J/K, twin's cabin heat capacity; Petraglia et al. 2015 model ~600 kg air equivalent
ENV = 20.0               # W/K, closed-cabin envelope (twin); Petraglia et al. 2015: 30 m2 x 0.7 W/m2K = 21 W/K
EXCH = 80.0              # W/K, DC heat exchanger of the 'kirsal' template
HEAT = 3000 * 0.45 + 150 # W, cabin share of 3 kW DC load + rectifier loss (approx.)
SUN = 300.0              # W midday solar gain (twin)
START = 25.0             # cabin at the A/C setpoint when the grid goes
AUTONOMY_H = 4.0         # placeholder battery autonomy for comparison
LIMIT_C = 45.0           # ETSI EN 300 019-1-3 V2.4.1 Table 1: class 3.1 'exceptional' high, after cooling fails

def temps(station):
    raw = urllib.request.urlopen(ISD.format(station)).read()
    t = np.full(366 * 24, np.nan)
    for line in gzip.open(io.BytesIO(raw), "rt"):
        f = line.split()
        if int(f[4]) == -9999: continue
        doy = (np.datetime64(f"{f[0]}-{f[1]}-{f[2]}") - np.datetime64("2024-01-01")).astype(int)
        t[doy * 24 + int(f[3])] = int(f[4]) / 10
    idx = np.arange(t.size); ok = ~np.isnan(t)
    return np.interp(idx, idx[ok], t[ok])  # UTC hours

def time_to(limit, out, h0, g):
    T = START
    for m in range(12 * 60):
        hr = h0 + m / 60; i = int(hr)
        if i + 1 >= out.size: return None
        to = out[i] + (out[i + 1] - out[i]) * (hr - i)
        local = (hr + 3) % 24
        sun = SUN * max(0.0, math.sin(math.pi * (local - 6) / 12))
        T += (HEAT + sun - g * (T - to)) * 60 / C
        if T >= limit: return m / 60
    return None

for name, path in [("Antalya", "173000"), ("Diyarbakır", "172800"), ("Ankara", "171300"), ("Erzurum", "170960")]:
    out = temps(path)
    for g, label in [(ENV, "fan yok"), (ENV + EXCH, "DC eşanjör")]:
        res = []
        for h0 in range(0, out.size - 13, 3):
            t = time_to(LIMIT_C, out, h0, g)
            res.append(12.0 if t is None else t)
        res = np.array(res)
        jul = res[(np.arange(res.size) * 3 // 24 >= 182) & (np.arange(res.size) * 3 // 24 < 213)]
        print(f"{name:11s} {label:10s} 45°C'ye: yıl medyan {np.median(res):5.1f} sa | temmuz medyan {np.median(jul):5.1f} sa, "
              f"temmuz en kötü {jul.min():4.1f} sa | {AUTONOMY_H:.0f} sa içinde aşan kesinti payı: yıl %{100*np.mean(res<AUTONOMY_H):.0f}, temmuz %{100*np.mean(jul<AUTONOMY_H):.0f}")
