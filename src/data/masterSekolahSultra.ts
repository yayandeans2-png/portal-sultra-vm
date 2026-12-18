import type { Jenjang, StatusSekolah } from '../types/education.ts';

export interface MasterSchoolRef {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  statusSekolah: StatusSekolah;
  kabupatenKota: string;
}

// Database Acuan Resmi Sekolah SMA, SMK, dan SLB Provinsi Sulawesi Tenggara
// Sumber: Salinan_Database_Pendataan_SULTRA_Master (595 satuan pendidikan di 17 Kab/Kota)
export const MASTER_SEKOLAH_SULTRA: MasterSchoolRef[] = [
  {
    "npsn": "70056656",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA DIAN BINA MULIA KABUPATEN BOMBANA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70060437",
    "namaSekolah": "SEKOLAH MENENGAH ATAS SWASTA HAMZANWADI NW KABUPATEN BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69958956",
    "namaSekolah": "SLBN 1 BOMBANA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40402959",
    "namaSekolah": "SMA NEGERI 01 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40402471",
    "namaSekolah": "SMA NEGERI 02 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404032",
    "namaSekolah": "SMA NEGERI 03 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404059",
    "namaSekolah": "SMA NEGERI 04 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40402475",
    "namaSekolah": "SMA NEGERI 05 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404035",
    "namaSekolah": "SMA NEGERI 06 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40403611",
    "namaSekolah": "SMA NEGERI 07 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404221",
    "namaSekolah": "SMA NEGERI 08 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40402470",
    "namaSekolah": "SMA NEGERI 09 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404060",
    "namaSekolah": "SMA NEGERI 10 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40403610",
    "namaSekolah": "SMA NEGERI 11 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69760844",
    "namaSekolah": "SMA NEGERI 12 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40403608",
    "namaSekolah": "SMA NEGERI 13 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404728",
    "namaSekolah": "SMA NEGERI 14 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40402960",
    "namaSekolah": "SMA NEGERI 15 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70011749",
    "namaSekolah": "SMA NEGERI 19 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69893426",
    "namaSekolah": "SMA SWASTA BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70005136",
    "namaSekolah": "SMA SWASTA ISLAM TERPADU AL-WAHDAH BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69895906",
    "namaSekolah": "SMA SWASTA MATABUNDU",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69764514",
    "namaSekolah": "SMA SWASTA POLEANG TENGGARA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69760845",
    "namaSekolah": "SMA SWASTA TONGKOSENG",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404279",
    "namaSekolah": "SMA SWASTA TONTONUNU",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40405846",
    "namaSekolah": "SMAN 16 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70002765",
    "namaSekolah": "SMAN 17 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69995713",
    "namaSekolah": "SMAN 18 BOMBANA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69991685",
    "namaSekolah": "SMAS ISLAM NUSANTARA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40402961",
    "namaSekolah": "SMK NEGERI 01 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40403612",
    "namaSekolah": "SMK NEGERI 02 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404280",
    "namaSekolah": "SMK NEGERI 03 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404977",
    "namaSekolah": "SMK NEGERI 04 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40405844",
    "namaSekolah": "SMK NEGERI 05 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40403607",
    "namaSekolah": "SMK NEGERI 06 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "40404119",
    "namaSekolah": "SMK NEGERI 07 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70004747",
    "namaSekolah": "SMK NEGERI 08 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70050139",
    "namaSekolah": "SMK NEGERI 09 BOMBANA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69982411",
    "namaSekolah": "SMKS GIAT BANGUN NEGERI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "69989957",
    "namaSekolah": "SMKS PELAYARAN NIAGA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Bombana"
  },
  {
    "npsn": "70057148",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA HIMAYATUDDIN LAMBUSANGO KABUPATEN BUTON",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69986505",
    "namaSekolah": "SLBS AMALIA BUTON RAYA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69900408",
    "namaSekolah": "SMA NEGERI 2 LASALIMU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69733994",
    "namaSekolah": "SMA NEGERI 2 LASALIMU SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69734190",
    "namaSekolah": "SMA NEGERI 2 SIOTAPINA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69893469",
    "namaSekolah": "SMA NEGERI 2 WABULA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69822764",
    "namaSekolah": "SMA NEGERI 3 KAPONTORI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "60730080",
    "namaSekolah": "SMA NEGERI 3 LASALIMU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "70010573",
    "namaSekolah": "SMA NEGERI 4 LASALIMU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69892733",
    "namaSekolah": "SMA NEGERI 4 PASARWAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69900407",
    "namaSekolah": "SMA NEGERI 5 PASARWAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "70009919",
    "namaSekolah": "SMA NEGERI 6 PASARWAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "70050135",
    "namaSekolah": "SMA NEGERI 7 PASARWAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40401100",
    "namaSekolah": "SMAN 1 KAPONTORI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40401165",
    "namaSekolah": "SMAN 1 LASALIMU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40401160",
    "namaSekolah": "SMAN 1 LASALIMU SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40401134",
    "namaSekolah": "SMAN 1 PASARWAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40401162",
    "namaSekolah": "SMAN 1 SIOTAPINA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40403034",
    "namaSekolah": "SMAN 1 WABULA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40403043",
    "namaSekolah": "SMAN 1 WOLOWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40401101",
    "namaSekolah": "SMAN 2 KAPONTORI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40404610",
    "namaSekolah": "SMAN 2 PASARWAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40403038",
    "namaSekolah": "SMAN 3 PASAR WAJO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69963939",
    "namaSekolah": "SMAN 3 SIOTAPINA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69892367",
    "namaSekolah": "SMAN 4 SIOTAPINA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "60730081",
    "namaSekolah": "SMAS LABUANDIRI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69727467",
    "namaSekolah": "SMK INSAN UKHWAN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40403045",
    "namaSekolah": "SMKN 1 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40404180",
    "namaSekolah": "SMKN 2 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "60726557",
    "namaSekolah": "SMKN 3 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69763260",
    "namaSekolah": "SMKN 4 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "60728811",
    "namaSekolah": "SMKN 5 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69893470",
    "namaSekolah": "SMKN 6 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69931745",
    "namaSekolah": "SMKN 7 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69989826",
    "namaSekolah": "SMKN 8 BUTON",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "40405230",
    "namaSekolah": "SMKS KESEHATAN BAKTI HUSADA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "69757947",
    "namaSekolah": "SMKS TELEMATIKA LAMBUSANGO",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton"
  },
  {
    "npsn": "70057144",
    "namaSekolah": "SEKOLAH MENENGAH KEJURUAN SWASTA SATMANGGI KABUPATEN BUTON SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69952208",
    "namaSekolah": "SLBS AL KAHFI BUTON SELATAN",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69822761",
    "namaSekolah": "SMA NEGERI 1 BATU ATAS",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69874624",
    "namaSekolah": "SMA NEGERI 2 BATAUGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "70047901",
    "namaSekolah": "SMA NEGERI 2 BATU ATAS",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69799875",
    "namaSekolah": "SMA NEGERI 2 SAMPOLAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "70051349",
    "namaSekolah": "SMA NEGERI 2 SIOMPU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69900401",
    "namaSekolah": "SMA NEGERI 3 LAPANDEWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69799876",
    "namaSekolah": "SMA NEGERI 3 SAMPOLAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69946465",
    "namaSekolah": "SMA NEGERI 4 SAMPOLAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69946466",
    "namaSekolah": "SMA NEGERI 5 SAMPOLAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40401157",
    "namaSekolah": "SMAN 1 BATAUGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40401158",
    "namaSekolah": "SMAN 1 KADATUA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40401164",
    "namaSekolah": "SMAN 1 LAPANDEWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40401133",
    "namaSekolah": "SMAN 1 SAMPOLAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40404722",
    "namaSekolah": "SMAN 1 SIOMPU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40403033",
    "namaSekolah": "SMAN 1 SIOMPU BARAT",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "60725217",
    "namaSekolah": "SMAN 2 LAPANDEWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69989973",
    "namaSekolah": "SMAN 3 BATAUGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "70029620",
    "namaSekolah": "SMAN 6 SAMPOLAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69892739",
    "namaSekolah": "SMKN 1 BUTON SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40403044",
    "namaSekolah": "SMKN 2 BUTON SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "69946472",
    "namaSekolah": "SMKN 3 BUTON SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "40404991",
    "namaSekolah": "SMKS AL SAFITRI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Selatan"
  },
  {
    "npsn": "70058867",
    "namaSekolah": "SEKOLAH RAKYAT MENENGAH ATAS TERINTEGRASI 69 BUTON TENGAH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "70012451",
    "namaSekolah": "SLBS NURUL FALAH",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69986922",
    "namaSekolah": "SLBS PERINTIS LAKAPERA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69896393",
    "namaSekolah": "SMA NEGERI 2 MAWASANGKA TENGAH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69947493",
    "namaSekolah": "SMA NEGERI 2 MAWASANGKA TIMUR",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69763259",
    "namaSekolah": "SMA NEGERI 2 TALAGA RAYA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "60726533",
    "namaSekolah": "SMA NEGERI 3 GU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69947407",
    "namaSekolah": "SMA NEGERI 4 LAKUDO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40401156",
    "namaSekolah": "SMAN 1 GU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40403031",
    "namaSekolah": "SMAN 1 LAKUDO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40401135",
    "namaSekolah": "SMAN 1 MAWASANGKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40403039",
    "namaSekolah": "SMAN 1 MAWASANGKA TENGAH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40403040",
    "namaSekolah": "SMAN 1 MAWASANGKA TIMUR",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "60730083",
    "namaSekolah": "SMAN 1 SANGIA WAMBULU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40404163",
    "namaSekolah": "SMAN 1 TALAGA RAYA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69822762",
    "namaSekolah": "SMAN 2 GU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69733993",
    "namaSekolah": "SMAN 2 LAKUDO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40405284",
    "namaSekolah": "SMAN 2 MAWASANGKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "60730086",
    "namaSekolah": "SMAN 3 LAKUDO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40406670",
    "namaSekolah": "SMAN 3 MAWASANGKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40401166",
    "namaSekolah": "SMAS LAKINA LIMBO",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40404169",
    "namaSekolah": "SMK BINA BAKTI MAWASANGKA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40404618",
    "namaSekolah": "SMKN 1 BUTON TENGAH",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "40404615",
    "namaSekolah": "SMKN 2 BUTON TENGAH",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69899295",
    "namaSekolah": "SMKN 3 BUTON TENGAH",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69947402",
    "namaSekolah": "SMKN 4 BUTON TENGAH",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69953457",
    "namaSekolah": "SMKN 5 BUTON TENGAH",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69966974",
    "namaSekolah": "SMKN 6 BUTON TENGAH",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "60726558",
    "namaSekolah": "SMKS AL GHURABA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69995963",
    "namaSekolah": "SMKS PERIKANAN OENGKOLAKI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69995877",
    "namaSekolah": "SMKS PESRA AL-AMIN MAWASANGKA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "60730207",
    "namaSekolah": "SMKS WAKEAKEA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Tengah"
  },
  {
    "npsn": "69960640",
    "namaSekolah": "SLBN 1 BUTON UTARA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69978369",
    "namaSekolah": "SLBS LANGKOLU",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69904787",
    "namaSekolah": "SMA NEGERI 1 BONEGUNU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69943865",
    "namaSekolah": "SMA NEGERI 3 KULISUSU UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40403870",
    "namaSekolah": "SMAN 1 KAMBOWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404132",
    "namaSekolah": "SMAN 1 KULISUSU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404133",
    "namaSekolah": "SMAN 1 KULISUSU BARAT",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40403871",
    "namaSekolah": "SMAN 1 KULISUSU UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40403872",
    "namaSekolah": "SMAN 1 WAKORUMBA UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404750",
    "namaSekolah": "SMAN 2 KAMBOWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404131",
    "namaSekolah": "SMAN 2 KULISUSU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69762606",
    "namaSekolah": "SMAN 2 KULISUSU UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69822766",
    "namaSekolah": "SMAN 3 KULISUSU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404758",
    "namaSekolah": "SMKN 1 BUTON UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404763",
    "namaSekolah": "SMKN 2 BUTON UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40404751",
    "namaSekolah": "SMKN 3 BUTON UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "40406060",
    "namaSekolah": "SMKN 4 BUTON UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69822765",
    "namaSekolah": "SMKN 6 BUTON UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "69859367",
    "namaSekolah": "SMKS BAHRUL ULUM",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Buton Utara"
  },
  {
    "npsn": "70056034",
    "namaSekolah": "SEKOLAH MENENGAH ATAS ISLAM TERPADU NURUL IMAN POMALAA KABUPATEN KOLAKA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "70049637",
    "namaSekolah": "SEKOLAH MENENGAH KEJURUAN SWASTA TEKNOLOGI PERTAMBANGAN KOLAKA KABUPATEN KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401627",
    "namaSekolah": "SLBN 1 KOLAKA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403413",
    "namaSekolah": "SLBN 2 KOLAKA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40404026",
    "namaSekolah": "SLBN 3 KOLAKA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403606",
    "namaSekolah": "SLBN 4 KOLAKA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40404139",
    "namaSekolah": "SLBS CEMERLANG",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40404605",
    "namaSekolah": "SLBS POMALAA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69985271",
    "namaSekolah": "SLBS TOARI TUNAS JAYA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69896044",
    "namaSekolah": "SLBS TOSIBA KOLAKA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69896142",
    "namaSekolah": "SLBS TUNAS HARAPAN MEKONGGA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401523",
    "namaSekolah": "SLBS WUNDULAKO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69864668",
    "namaSekolah": "SMA ISLAM TERPADU AL MAWADDAH WARRAHMAH KOLAKA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401533",
    "namaSekolah": "SMAN 1 KOLAKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403563",
    "namaSekolah": "SMAN 1 LATAMBAGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401535",
    "namaSekolah": "SMAN 1 POMALAA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403792",
    "namaSekolah": "SMAN 1 SAMATURU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403726",
    "namaSekolah": "SMAN 1 TANGGETADA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403598",
    "namaSekolah": "SMAN 1 TOARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403559",
    "namaSekolah": "SMAN 1 WATUBANGGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401537",
    "namaSekolah": "SMAN 1 WOLO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401538",
    "namaSekolah": "SMAN 1 WUNDULAKO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401539",
    "namaSekolah": "SMAN 2 KOLAKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "70046557",
    "namaSekolah": "SMAS IT ASHABUL YAMIN KOLAKA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69996231",
    "namaSekolah": "SMAS IT NUR SYAMZAM",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "70010463",
    "namaSekolah": "SMAS IT WAHDAH ISLAMIYAH POMALAA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69992502",
    "namaSekolah": "SMAS IT WIHDATUL UMMAH",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403564",
    "namaSekolah": "SMAS MUHAMMADIYAH DAWI-DAWI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40404213",
    "namaSekolah": "SMKN 8 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40401540",
    "namaSekolah": "SMKN 1 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40404266",
    "namaSekolah": "SMKN 10 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69752780",
    "namaSekolah": "SMKN 11 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69989972",
    "namaSekolah": "SMKN 12 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403566",
    "namaSekolah": "SMKN 2 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403569",
    "namaSekolah": "SMKN 3 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403570",
    "namaSekolah": "SMKN 4 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403561",
    "namaSekolah": "SMKN 5 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403571",
    "namaSekolah": "SMKN 6 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40403576",
    "namaSekolah": "SMKN 7 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40404251",
    "namaSekolah": "SMKN 9 KOLAKA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "40405292",
    "namaSekolah": "SMKS NURUL AMAL PETUDUA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69760758",
    "namaSekolah": "SMKS TRIJAYA SAKTI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka"
  },
  {
    "npsn": "69899142",
    "namaSekolah": "SLBN 1 KOLAKA TIMUR",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69900467",
    "namaSekolah": "SMA NEGERI 1 DANGIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69830521",
    "namaSekolah": "SMA NEGERI 1 LALOLAE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40405270",
    "namaSekolah": "SMA NEGERI 1 TINONDO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69819336",
    "namaSekolah": "SMA NEGERI 1 UEESI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69899230",
    "namaSekolah": "SMA NEGERI 2 LADONGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69760760",
    "namaSekolah": "SMAN 1 AERE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40401522",
    "namaSekolah": "SMAN 1 LADONGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40404263",
    "namaSekolah": "SMAN 1 LAMBANDIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40401534",
    "namaSekolah": "SMAN 1 MOWEWE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40403596",
    "namaSekolah": "SMAN 1 POLI-POLIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40401536",
    "namaSekolah": "SMAN 1 TIRAWUTA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40403560",
    "namaSekolah": "SMAN 1 ULUIWOI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69774790",
    "namaSekolah": "SMAN 2 LAMBANDIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69824437",
    "namaSekolah": "SMAN 3 LAMBANDIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40403568",
    "namaSekolah": "SMKN 1 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40403595",
    "namaSekolah": "SMKN 2 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40404273",
    "namaSekolah": "SMKN 3 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40404589",
    "namaSekolah": "SMKN 4 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40404261",
    "namaSekolah": "SMKN 5 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "40404614",
    "namaSekolah": "SMKN 6 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69760757",
    "namaSekolah": "SMKN 7 KOLAKA TIMUR",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69760756",
    "namaSekolah": "SMKS HUSADA LABATAMBA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "69760759",
    "namaSekolah": "SMKS KESEHATAN AL-MUNAWARAH",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Timur"
  },
  {
    "npsn": "70064040",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA ANAK NEGERI KATOI",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70064029",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA BERKAH AL MUJAHIDIN",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70042687",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA BINA INSAN LASUSUA KABUPATEN KOLAKA UTARA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70061257",
    "namaSekolah": "SEKOLAH MENENGAH ATAS NEGERI 1 NGAPA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70061082",
    "namaSekolah": "SEKOLAH MENENGAH ATAS NEGERI 1 PAKUE UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70058024",
    "namaSekolah": "SEKOLAH MENENGAH ATAS USAMAH BIN ZAID KABUPATEN KOLAKA UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "69892823",
    "namaSekolah": "SMA NEGERI 1 POREHU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40402195",
    "namaSekolah": "SMAN 1 BATU PUTIH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40403524",
    "namaSekolah": "SMAN 1 KODEOHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40402194",
    "namaSekolah": "SMAN 1 LASUSUA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40402182",
    "namaSekolah": "SMAN 1 PAKUE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70033944",
    "namaSekolah": "SMAN 1 RANTEANGIN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "69973312",
    "namaSekolah": "SMAN 1 TOLALA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40404690",
    "namaSekolah": "SMAS H AGUSSALIM KATOI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "69972967",
    "namaSekolah": "SMAS MUHAMMADIYAH PAKUE",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40403525",
    "namaSekolah": "SMKN 1 KOLAKA UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40403526",
    "namaSekolah": "SMKN 2 KOLAKA UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40404475",
    "namaSekolah": "SMKN 3 KOLAKA UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "40404585",
    "namaSekolah": "SMKN 4 KOLAKA UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "69788259",
    "namaSekolah": "SMKN 5 KOLAKA UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Kolaka Utara"
  },
  {
    "npsn": "70057100",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA ALANFAL HIDAYAT ANGGALOMOARE KABUPATEN KONAWE",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40405729",
    "namaSekolah": "SLB BINA MANDIRI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402837",
    "namaSekolah": "SLB INALAHI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400411",
    "namaSekolah": "SLBN 1 KONAWE",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404158",
    "namaSekolah": "SLBN 2 KONAWE",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69991537",
    "namaSekolah": "SLBS ADIGUNA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403672",
    "namaSekolah": "SLBS CAHAYA NUSANTARA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403668",
    "namaSekolah": "SMA NEGERI 1 KONAWE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69945219",
    "namaSekolah": "SMA NEGERI 1 MOROSI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "70039765",
    "namaSekolah": "SMA NEGERI 1 PADANGGUNI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403665",
    "namaSekolah": "SMA NEGERI 1 WONGGEDUKU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402857",
    "namaSekolah": "SMAN 1 ABUKI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404643",
    "namaSekolah": "SMAN 1 AMONGGEDO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403658",
    "namaSekolah": "SMAN 1 ANGGABERI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "60726578",
    "namaSekolah": "SMAN 1 ASINUA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402858",
    "namaSekolah": "SMAN 1 BESULUTU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403660",
    "namaSekolah": "SMAN 1 BONDOALA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404159",
    "namaSekolah": "SMAN 1 KAPOIALA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400238",
    "namaSekolah": "SMAN 1 LAMBUYA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403661",
    "namaSekolah": "SMAN 1 MELUHU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400240",
    "namaSekolah": "SMAN 1 PONDIDAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404028",
    "namaSekolah": "SMAN 1 PURIALA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69759039",
    "namaSekolah": "SMAN 1 ROUTA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400241",
    "namaSekolah": "SMAN 1 SAMPARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402860",
    "namaSekolah": "SMAN 1 SOROPIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "60726579",
    "namaSekolah": "SMAN 1 TONGAUNA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403663",
    "namaSekolah": "SMAN 1 UEPAY",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400242",
    "namaSekolah": "SMAN 1 UNAAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400244",
    "namaSekolah": "SMAN 1 WAWOTOBI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40400232",
    "namaSekolah": "SMAN 2 UNAAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403355",
    "namaSekolah": "SMAN 2 WAWOTOBI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "70011524",
    "namaSekolah": "SMAS INTEGRAL HIDAYATULLAH KONAWE",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "70006239",
    "namaSekolah": "SMAS ISLAM TERPADU AL ISHLAH",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402865",
    "namaSekolah": "SMAS KURNIA PUDAY",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402868",
    "namaSekolah": "SMAS NASIONAL WAWOTOBI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69971662",
    "namaSekolah": "SMAS TRIDHARMA MKGR UNAAHA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69954258",
    "namaSekolah": "SMK BASTREN MIFTAHUL HUDA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402870",
    "namaSekolah": "SMKN 1 KONAWE",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40402871",
    "namaSekolah": "SMKN 2 KONAWE",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404101",
    "namaSekolah": "SMKN 3 KONAWE",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69888794",
    "namaSekolah": "SMKN 4 KONAWE",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "69942091",
    "namaSekolah": "SMKN 6 KONAWE",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404603",
    "namaSekolah": "SMKNPP 5 KONAWE",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40404099",
    "namaSekolah": "SMKS AL MUJAHIDIN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403356",
    "namaSekolah": "SMKS AL MUNAWWARAH",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "40403670",
    "namaSekolah": "SMKS KESEHATAN UNAAHA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "60725086",
    "namaSekolah": "SMKS TERPADU AL ANSHAR",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe"
  },
  {
    "npsn": "76358386",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA NUR FITRAH INSANI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "69992667",
    "namaSekolah": "SLBS ABCDE CAHAYA KONKEP",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "40400243",
    "namaSekolah": "SMAN 1 WAWONII",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "40403664",
    "namaSekolah": "SMAN 1 WAWONII TENGAH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "60726577",
    "namaSekolah": "SMAN 1 WAWONII TENGGARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "40402859",
    "namaSekolah": "SMAN 1 WAWONII TIMUR",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "40404037",
    "namaSekolah": "SMAN 1 WAWONII UTARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "70003959",
    "namaSekolah": "SMAN 2 WAWONII TENGGARA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "40403669",
    "namaSekolah": "SMKN 1 KONAWE KEPULAUAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "69932457",
    "namaSekolah": "SMKN 2 KONAWE KEPULAUAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "69932588",
    "namaSekolah": "SMKN 3 KONAWE KEPULAUAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "69763255",
    "namaSekolah": "SMKS KESEHATAN WAWONII",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Kepulauan"
  },
  {
    "npsn": "70060036",
    "namaSekolah": "SEKOLAH MENENGAH ATAS UNGGUL GARUDA KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69786842",
    "namaSekolah": "SLB FITRAH LAKOMEA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40408932",
    "namaSekolah": "SLBN 1 KONAWE SELATAN",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69900225",
    "namaSekolah": "SLBS CHINTA SALSABILA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "60730208",
    "namaSekolah": "SLBS IKA WUNA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69995965",
    "namaSekolah": "SLBS NUR FADILLAH MAFAZA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69864688",
    "namaSekolah": "SMA INTEGRAL MINHAJUT THULLAB",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69932498",
    "namaSekolah": "SMA KEBERBAKATAN OLAHRAGA BAHTERAMAS",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405117",
    "namaSekolah": "SMA NEGERI 22 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40401877",
    "namaSekolah": "SMAN 1 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404815",
    "namaSekolah": "SMAN 10 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403343",
    "namaSekolah": "SMAN 11 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403349",
    "namaSekolah": "SMAN 12 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405048",
    "namaSekolah": "SMAN 13 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405015",
    "namaSekolah": "SMAN 14 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405084",
    "namaSekolah": "SMAN 15 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404847",
    "namaSekolah": "SMAN 16 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405055",
    "namaSekolah": "SMAN 17 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405077",
    "namaSekolah": "SMAN 18 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405054",
    "namaSekolah": "SMAN 19 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40401876",
    "namaSekolah": "SMAN 2 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404848",
    "namaSekolah": "SMAN 20 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405268",
    "namaSekolah": "SMAN 21 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69977465",
    "namaSekolah": "SMAN 23 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "69995755",
    "namaSekolah": "SMAN 24 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40401875",
    "namaSekolah": "SMAN 3 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403344",
    "namaSekolah": "SMAN 4 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403379",
    "namaSekolah": "SMAN 5 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40401873",
    "namaSekolah": "SMAN 6 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403342",
    "namaSekolah": "SMAN 7 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40401874",
    "namaSekolah": "SMAN 8 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405113",
    "namaSekolah": "SMAN 9 KONAWE SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403372",
    "namaSekolah": "SMAS AL HIJRAH LAINEA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403376",
    "namaSekolah": "SMAS BIMA MAROA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403352",
    "namaSekolah": "SMAS KURNIA KOLONO",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403354",
    "namaSekolah": "SMKN 1 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405083",
    "namaSekolah": "SMKN 10 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40403165",
    "namaSekolah": "SMKN 2 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404850",
    "namaSekolah": "SMKN 3 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404852",
    "namaSekolah": "SMKN 4 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404851",
    "namaSekolah": "SMKN 5 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404996",
    "namaSekolah": "SMKN 6 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40404849",
    "namaSekolah": "SMKN 7 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405770",
    "namaSekolah": "SMKN 8 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "40405013",
    "namaSekolah": "SMKN 9 KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "70009922",
    "namaSekolah": "SMKS TERPADU KONAWE SELATAN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Selatan"
  },
  {
    "npsn": "70036969",
    "namaSekolah": "SLBS DYAH MANDIRI WOIKONGGO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "60726488",
    "namaSekolah": "SLBS WANGGUDU",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40403973",
    "namaSekolah": "SMA NEGERI 1 LEMBO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40403969",
    "namaSekolah": "SMAN 1 ASERA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "69888827",
    "namaSekolah": "SMAN 1 LANDAWE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40404671",
    "namaSekolah": "SMAN 1 LANGGIKIMA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40403970",
    "namaSekolah": "SMAN 1 LASOLO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "69753153",
    "namaSekolah": "SMAN 1 LASOLO KEPULAUAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40404709",
    "namaSekolah": "SMAN 1 MOTUI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40403968",
    "namaSekolah": "SMAN 1 OHEO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40403971",
    "namaSekolah": "SMAN 1 SAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40403972",
    "namaSekolah": "SMAN 1 WIWIRANO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40404710",
    "namaSekolah": "SMAN 2 ASERA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40404711",
    "namaSekolah": "SMKN 1 KONAWE UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "69897079",
    "namaSekolah": "SMKN 2 KONAWE UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "69900197",
    "namaSekolah": "SMKN 3 KONAWE UTARA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "40405854",
    "namaSekolah": "SMKS KESEHATAN NUSANTARA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "69972968",
    "namaSekolah": "SMKS PERTAMBANGAN NUR WATUKILA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Konawe Utara"
  },
  {
    "npsn": "70063269",
    "namaSekolah": "SEKOLAH MENENGAH ATAS (SMA) NEGERI 1 TOWEA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70062863",
    "namaSekolah": "SEKOLAH MENENGAH ATAS NEGERI (SMAN) 2 KABAWO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70056780",
    "namaSekolah": "SEKOLAH MENENGAH KEJURUAN SWASTA WARUMBEI KABUPATEN MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400884",
    "namaSekolah": "SLB ABCD WATOPUTE",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "60728677",
    "namaSekolah": "SLB KARAIMAMU",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404979",
    "namaSekolah": "SLB PERMATA BUNDA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400729",
    "namaSekolah": "SLB SAMATA KASIH",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404147",
    "namaSekolah": "SLBN 1 MUNA",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40402947",
    "namaSekolah": "SLBS ABCD INSAN MANDIRI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400728",
    "namaSekolah": "SLBS ABC RAHA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40402945",
    "namaSekolah": "SLBS AMAL BHAKTI KABAWO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404968",
    "namaSekolah": "SLBS AMET JAYA RAHA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40405289",
    "namaSekolah": "SLBS ANUGRAH HATI MUNA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69876123",
    "namaSekolah": "SLBS ANUGRAH MATAHARI MUNA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69984216",
    "namaSekolah": "SLBS FIIHA MUSTOFA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69955182",
    "namaSekolah": "SLBS HARAPAN KITA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69872325",
    "namaSekolah": "SLBS KATOBU",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40405851",
    "namaSekolah": "SLBS MUTIARA BONTU-BONTU",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69752434",
    "namaSekolah": "SLBS PSDM TAMPO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69952310",
    "namaSekolah": "SLBS QISWAH AN-NAFI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404980",
    "namaSekolah": "SLBS SAMATA KASIH",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40405749",
    "namaSekolah": "SLBS SEHATI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70036420",
    "namaSekolah": "SLBS SINAR JAYA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40405753",
    "namaSekolah": "SLBS TAMAN BAHAGIA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40402951",
    "namaSekolah": "SLBS TAMPO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404114",
    "namaSekolah": "SLBS THIMONINIGHO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69786272",
    "namaSekolah": "SLBS YLKN LAKARAMA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404214",
    "namaSekolah": "SMA NEGERI 1 BONE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400765",
    "namaSekolah": "SMA NEGERI 1 KABANGKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400766",
    "namaSekolah": "SMA NEGERI 1 KABAWO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40403527",
    "namaSekolah": "SMA NEGERI 1 LOGHIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400759",
    "namaSekolah": "SMA NEGERI 1 MALIGANO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400758",
    "namaSekolah": "SMA NEGERI 1 NAPABALANO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400746",
    "namaSekolah": "SMA NEGERI 1 PARIGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400751",
    "namaSekolah": "SMA NEGERI 1 PASIR PUTIH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400747",
    "namaSekolah": "SMA NEGERI 1 RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400750",
    "namaSekolah": "SMA NEGERI 1 TONGKUNO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400754",
    "namaSekolah": "SMA NEGERI 1 WAKORUMBA SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400767",
    "namaSekolah": "SMA NEGERI 1 WATOPUTE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40403157",
    "namaSekolah": "SMA NEGERI 2 PARIGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40403974",
    "namaSekolah": "SMA NEGERI 2 RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40403875",
    "namaSekolah": "SMA NEGERI 2 TONGKUNO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400755",
    "namaSekolah": "SMA NEGERI 3 RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40403156",
    "namaSekolah": "SMA NEGERI 4 RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69952362",
    "namaSekolah": "SMA SWASTA IBNU ABBAS",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69849635",
    "namaSekolah": "SMA SWASTA ILMANAH",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70011004",
    "namaSekolah": "SMA SWASTA MUNA BAKTI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69831515",
    "namaSekolah": "SMA SWASTA USWATUN BAHARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404879",
    "namaSekolah": "SMAN 1 KONTUKOWUNA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404005",
    "namaSekolah": "SMAN 1 KONTUNAGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "60730202",
    "namaSekolah": "SMAN 1 MAROBO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69788704",
    "namaSekolah": "SMAN 1 TONGKUNO SELATAN",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69786271",
    "namaSekolah": "SMAN 2 WATOPUTE",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70027313",
    "namaSekolah": "SMAS AL AZZA JAYA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404081",
    "namaSekolah": "SMAS AL MAARIF",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69788706",
    "namaSekolah": "SMAS ANUGRAH KUSUMA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "60730206",
    "namaSekolah": "SMAS DARUL FIKRI LABUNGKA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400745",
    "namaSekolah": "SMAS MUHAMMADIYAH RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70036970",
    "namaSekolah": "SMAS NAUVAL AQIILAH",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70036095",
    "namaSekolah": "SMAS NURUN NAHDLATAIN RAHA IBS",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400761",
    "namaSekolah": "SMAS PGRI RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69727587",
    "namaSekolah": "SMAS TAMPO",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400762",
    "namaSekolah": "SMAS WAMELAI RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400763",
    "namaSekolah": "SMAS YAPRIS RAHA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69942893",
    "namaSekolah": "SMK BINA BANGSA LASALEPA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69961153",
    "namaSekolah": "SMK KETERAMPILAN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69954006",
    "namaSekolah": "SMK SWASTA KELAUTAN DAN PERIKANAN MITRA BANGSA TOWEA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69960590",
    "namaSekolah": "SMK SWASTA TEKNOLOGI INFORMATIKA LOHIA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69952366",
    "namaSekolah": "SMK SWASTA TEKNOLOGI MALIGANO",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69966027",
    "namaSekolah": "SMK TUNAS BANGSA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400756",
    "namaSekolah": "SMKN 1 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400757",
    "namaSekolah": "SMKN 2 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40400772",
    "namaSekolah": "SMKN 3 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40403159",
    "namaSekolah": "SMKN 4 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404659",
    "namaSekolah": "SMKN 5 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404658",
    "namaSekolah": "SMKN 6 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69849407",
    "namaSekolah": "SMKN 7 MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70009916",
    "namaSekolah": "SMKS BINA BANGSA PARIGI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69986208",
    "namaSekolah": "SMKS CEMERLANG BATUKARA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70013943",
    "namaSekolah": "SMKS KAMBAWUNA RAHA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70036971",
    "namaSekolah": "SMKS KAMBERA KAKUNI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404276",
    "namaSekolah": "SMKS KARYA PERSADA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404068",
    "namaSekolah": "SMKS KELAUTAN DAN PERIKANAN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69900000",
    "namaSekolah": "SMKS LAGHUMBO",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70009945",
    "namaSekolah": "SMKS MANGUNTARA AL-FATTAH",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "40404988",
    "namaSekolah": "SMKS PELAYARAN KARYA PERSADA NAPABALANO",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69831541",
    "namaSekolah": "SMKS PERMATA BANGSA RAHA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70042255",
    "namaSekolah": "SMKS PERTAMBANGAN KABUPATEN MUNA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69786270",
    "namaSekolah": "SMKS PERTANIAN AL-FATH-TAN URAZA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "69992500",
    "namaSekolah": "SMKS WAPUNTO",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna"
  },
  {
    "npsn": "70012428",
    "namaSekolah": "SLB SWASTA AL-KHAIRIYAH",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69965360",
    "namaSekolah": "SLBN 1 MUNA BARAT",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69939582",
    "namaSekolah": "SLBS AMAL AL-HAZI 1",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69888649",
    "namaSekolah": "SLBS AMAL AL-HAZI 2",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40402949",
    "namaSekolah": "SLBS HASTA MANUNGGAL",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69896482",
    "namaSekolah": "SLBS TAMAN SARI KUSAMBI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69862394",
    "namaSekolah": "SLBS TANGKUMAHO",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "70028683",
    "namaSekolah": "SLBS TIMOASIGHO DESA LAGADI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "70011748",
    "namaSekolah": "SMA NEGERI 2 MAGINTI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40400748",
    "namaSekolah": "SMAN 1 BARANGKA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40400769",
    "namaSekolah": "SMAN 1 KUSAMBI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40400770",
    "namaSekolah": "SMAN 1 LAWA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40400771",
    "namaSekolah": "SMAN 1 MAGINTI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "60726464",
    "namaSekolah": "SMAN 1 NAPANO KUSAMBI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40405271",
    "namaSekolah": "SMAN 1 SAWERIGADI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40400749",
    "namaSekolah": "SMAN 1 TIKEP",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69974875",
    "namaSekolah": "SMAN 1 TIWORO TENGAH",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69899732",
    "namaSekolah": "SMAN 1 WADAGA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69734020",
    "namaSekolah": "SMAN 2 KUSAMBI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69948522",
    "namaSekolah": "SMAN 2 SAWERIGADI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "70029619",
    "namaSekolah": "SMAS ISLAM TERPADU ITTIBAUL ATSAR",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40404105",
    "namaSekolah": "SMKN 1 MUNA BARAT",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40402944",
    "namaSekolah": "SMKN 2 MUNA BARAT",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40404741",
    "namaSekolah": "SMKN 3 MUNA BARAT",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69948524",
    "namaSekolah": "SMKN 4 MUNA BARAT",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69899774",
    "namaSekolah": "SMKS BARAKATI MUNA BARAT",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "70013147",
    "namaSekolah": "SMKS HARAPAN MUDA BARAKATI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69896705",
    "namaSekolah": "SMKS KESEHATAN MUNA BARAT",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "69948525",
    "namaSekolah": "SMKS MARITIM",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Muna Barat"
  },
  {
    "npsn": "40404244",
    "namaSekolah": "SLBN 1 WAKATOBI",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "69849575",
    "namaSekolah": "SMA NEGERI 6 WANGI-WANGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40402335",
    "namaSekolah": "SMAN 1 BINONGKO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40402336",
    "namaSekolah": "SMAN 1 KALEDUPA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40402337",
    "namaSekolah": "SMAN 1 TOMIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40402338",
    "namaSekolah": "SMAN 1 WANGI-WANGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40403256",
    "namaSekolah": "SMAN 2 BINONGKO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40403259",
    "namaSekolah": "SMAN 2 KALEDUPA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40403275",
    "namaSekolah": "SMAN 2 TOMIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40403276",
    "namaSekolah": "SMAN 2 WANGI-WANGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40404881",
    "namaSekolah": "SMAN 3 BINONGKO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "70028374",
    "namaSekolah": "SMAN 3 TOMIA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40404229",
    "namaSekolah": "SMAN 3 WANGI-WANGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40405096",
    "namaSekolah": "SMAN 4 BINONGKO",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40404435",
    "namaSekolah": "SMAN 4 WANGI-WANGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40404745",
    "namaSekolah": "SMAN 5 WANGI-WANGI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "69812061",
    "namaSekolah": "SMAN KELAS KHUSUS PULAU RUNDUMA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40405097",
    "namaSekolah": "SMAN LENTEA",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "69774524",
    "namaSekolah": "SMAS MUHAMMADIYAH 1 WAKATOBI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "69761861",
    "namaSekolah": "SMAS MUHAMMADIYAH 2 WAKATOBI KALEDUPA",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40403273",
    "namaSekolah": "SMAS PLUS BABUSSALAM",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40405098",
    "namaSekolah": "SMK CITRA BAHARI WAKATOBI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "69952425",
    "namaSekolah": "SMK JIKUEJA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40404230",
    "namaSekolah": "SMKN 1 WAKATOBI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40403297",
    "namaSekolah": "SMKN 2 WAKATOBI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "70006238",
    "namaSekolah": "SMKS FORTUNA WAKATOBI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "40404436",
    "namaSekolah": "SMKS UNGGULAN WAKATOBI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kab. Wakatobi"
  },
  {
    "npsn": "70039156",
    "namaSekolah": "SEKOLAH MENENGAH KEJURUAN SWASTA PASIR MERAH KOTA BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402802",
    "namaSekolah": "SLBN 1 BAUBAU",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40404437",
    "namaSekolah": "SLBN 2 BAUBAU",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "69953507",
    "namaSekolah": "SLBS AL HALIM",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40404291",
    "namaSekolah": "SLBS KOKALUKUNA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "69952204",
    "namaSekolah": "SLBS MURHUM",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402741",
    "namaSekolah": "SLBS TAT TWAM ASI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402755",
    "namaSekolah": "SMA NEGERI 1 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402768",
    "namaSekolah": "SMA NEGERI 2 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402769",
    "namaSekolah": "SMA NEGERI 3 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402770",
    "namaSekolah": "SMA NEGERI 4 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402977",
    "namaSekolah": "SMA NEGERI 5 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402978",
    "namaSekolah": "SMA NEGERI 6 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "70011005",
    "namaSekolah": "SMA NEGERI 7 BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402980",
    "namaSekolah": "SMAS 1 MUH BAU-BAU",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402979",
    "namaSekolah": "SMAS 2 MUH BAU BAU",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402771",
    "namaSekolah": "SMAS BATARA GURU BAU BAU",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40404151",
    "namaSekolah": "SMAS DARUSSALAM",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402981",
    "namaSekolah": "SMAS MUTIARA BAUBAU",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402774",
    "namaSekolah": "SMKN 1 BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402775",
    "namaSekolah": "SMKN 2 BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402776",
    "namaSekolah": "SMKN 3 BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402772",
    "namaSekolah": "SMKN 4 BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "69734021",
    "namaSekolah": "SMKN 5 BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "69874374",
    "namaSekolah": "SMKN 6 BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40402983",
    "namaSekolah": "SMKS CAHAYA NUSANTARA BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "40403152",
    "namaSekolah": "SMKS KESEHATAN BAUBAU",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Baubau"
  },
  {
    "npsn": "70063943",
    "namaSekolah": "SEKOLAH LUAR BIASA SWASTA CAHAYA REZKY BONGGOEYA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70062864",
    "namaSekolah": "SEKOLAH MENENGAH KEJURUAN SWASTA (SMKS) METRORISET",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70058869",
    "namaSekolah": "SEKOLAH RAKYAT MENENGAH ATAS TERINTEGRASI 70 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70001155",
    "namaSekolah": "SLB AKSARA CENTRE",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69970046",
    "namaSekolah": "SLB KUSUMA BANGSA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40405787",
    "namaSekolah": "SLBN 1 KENDARI",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69892400",
    "namaSekolah": "SLBN 2 KENDARI",
    "jenjang": "SLB",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402674",
    "namaSekolah": "SLBS ABC MANDARA KENDARI BARAT",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69899137",
    "namaSekolah": "SLBS AHMAD JAYA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69899136",
    "namaSekolah": "SLBS AKBAR JAYA",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40403980",
    "namaSekolah": "SLBS B-F MANDARA KENDARI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69878012",
    "namaSekolah": "SLBS NUR HIDAYAH KENDARI",
    "jenjang": "SLB",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69953890",
    "namaSekolah": "SMA AL QURAN WAHDAH ISLAMIYAH",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70028686",
    "namaSekolah": "SMA BINA INSAN MANDIRI AL-MASRUR KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402589",
    "namaSekolah": "SMA KARTIKA XX-2 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70011526",
    "namaSekolah": "SMA NEGERI 12 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69969643",
    "namaSekolah": "SMA TAHFIDZUL QUR`AN MU`ADZ BIN JABAL KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70028469",
    "namaSekolah": "SMAIT AL QALAM KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402619",
    "namaSekolah": "SMAN 1 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69762786",
    "namaSekolah": "SMAN 10 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402556",
    "namaSekolah": "SMAN 11 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402618",
    "namaSekolah": "SMAN 2 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402617",
    "namaSekolah": "SMAN 3 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402616",
    "namaSekolah": "SMAN 4 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402615",
    "namaSekolah": "SMAN 5 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402614",
    "namaSekolah": "SMAN 6 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402623",
    "namaSekolah": "SMAN 7 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402624",
    "namaSekolah": "SMAN 8 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40403136",
    "namaSekolah": "SMAN 9 KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402558",
    "namaSekolah": "SMAS DDI KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402557",
    "namaSekolah": "SMAS HASRATI KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40404110",
    "namaSekolah": "SMAS HIDAYATULLAH",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402554",
    "namaSekolah": "SMAS ILMIAH KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70012427",
    "namaSekolah": "SMAS INKLUSI KINGDOM ACADEMY",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40403186",
    "namaSekolah": "SMAS KARYA PURN",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402635",
    "namaSekolah": "SMAS MUHAMMADIYAH KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402622",
    "namaSekolah": "SMAS OIKUMENE KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40403135",
    "namaSekolah": "SMAS SATRIA KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402620",
    "namaSekolah": "SMAS SEJAHTERA KENDARI",
    "jenjang": "SMA",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69849594",
    "namaSekolah": "SMK DEWI SARTIKA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69830516",
    "namaSekolah": "SMK PONPES DARUL MUKHLISIN",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69895909",
    "namaSekolah": "SMK TELKOM KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402629",
    "namaSekolah": "SMKN 1 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402625",
    "namaSekolah": "SMKN 2 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402628",
    "namaSekolah": "SMKN 3 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402627",
    "namaSekolah": "SMKN 4 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40404713",
    "namaSekolah": "SMKN 5 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69768147",
    "namaSekolah": "SMKN 6 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70010462",
    "namaSekolah": "SMKN 7 KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Negeri",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69982290",
    "namaSekolah": "SMKS AL-MUKHLIS",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "70031234",
    "namaSekolah": "SMKS BARAKATI KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40403187",
    "namaSekolah": "SMKS BINA BERSAMA KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402633",
    "namaSekolah": "SMKS EKA BHAKTI KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40403979",
    "namaSekolah": "SMKS KESEHATAN KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40405847",
    "namaSekolah": "SMKS KESEHATAN MANDONGA",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40404998",
    "namaSekolah": "SMKS LIFE SKILL KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "69986876",
    "namaSekolah": "SMKS MARITIM MUHAMMADIYAH KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402613",
    "namaSekolah": "SMKS PELAYARAN KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402631",
    "namaSekolah": "SMKS S KELAUTAN DAN PERIKANAN KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40402612",
    "namaSekolah": "SMKS SATRIA KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  },
  {
    "npsn": "40404553",
    "namaSekolah": "SMKS TUNAS HUSADA KENDARI",
    "jenjang": "SMK",
    "statusSekolah": "Swasta",
    "kabupatenKota": "Kota Kendari"
  }
];

export const MASTER_SEKOLAH_BY_NPSN: Record<string, MasterSchoolRef> = Object.fromEntries(
  MASTER_SEKOLAH_SULTRA.map((s) => [s.npsn, s])
);
