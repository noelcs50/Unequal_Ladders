"""
Minimal reader for Stata 13 (.dta format 117) files, standard library only.

We use it to read the One Summer Plus replication file without installing
pandas. It supports the numeric types and fixed-length strings used in that
file. Stata "missing" values are returned as None.

Usage:
    from read_dta import read_dta
    columns, rows = read_dta("path/to/file.dta")   # rows = list of dicts
"""

import struct

# Type codes in format 117 -> (struct code, byte size, smallest missing value)
NUMERIC_TYPES = {
    65530: ("b", 1, 101),                       # byte
    65529: ("h", 2, 32741),                     # int
    65528: ("l", 4, 2147483621),                # long
    65527: ("f", 4, 1.7014118346046923e38),     # float  (2^127)
    65526: ("d", 8, 8.98846567431158e307),      # double (2^1023)
}


def _between(buf, start_tag, end_tag, pos=0):
    a = buf.index(start_tag, pos) + len(start_tag)
    b = buf.index(end_tag, a)
    return a, b


def read_dta(path):
    with open(path, "rb") as f:
        buf = f.read()

    a, b = _between(buf, b"<release>", b"</release>")
    release = buf[a:b].decode()
    if release != "117":
        raise ValueError(f"Only .dta format 117 is supported, got {release}")

    a, b = _between(buf, b"<byteorder>", b"</byteorder>")
    bo = "<" if buf[a:b] == b"LSF" else ">"

    a, _ = _between(buf, b"<K>", b"</K>")
    k = struct.unpack(bo + "H", buf[a:a + 2])[0]
    a, _ = _between(buf, b"<N>", b"</N>")
    n = struct.unpack(bo + "I", buf[a:a + 4])[0]

    a, _ = _between(buf, b"<variable_types>", b"</variable_types>")
    types = list(struct.unpack(bo + "H" * k, buf[a:a + 2 * k]))

    a, _ = _between(buf, b"<varnames>", b"</varnames>")
    names = [buf[a + 33 * i:a + 33 * (i + 1)].split(b"\0")[0].decode("latin-1")
             for i in range(k)]

    # Build one struct format for a whole row
    fmt = bo
    for t in types:
        if t in NUMERIC_TYPES:
            fmt += NUMERIC_TYPES[t][0]
        elif 1 <= t <= 2045:
            fmt += f"{t}s"
        else:
            raise ValueError(f"Unsupported Stata type code {t} (e.g. strL)")
    row_size = struct.calcsize(fmt)

    a, _ = _between(buf, b"<data>", b"</data>")
    rows = []
    for r in range(n):
        values = struct.unpack_from(fmt, buf, a + r * row_size)
        row = {}
        for name, t, v in zip(names, types, values):
            if t in NUMERIC_TYPES:
                row[name] = None if v >= NUMERIC_TYPES[t][2] else v
            else:
                row[name] = v.split(b"\0")[0].decode("latin-1")
        rows.append(row)
    return names, rows
