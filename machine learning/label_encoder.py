import pickle
from sklearn.preprocessing import LabelEncoder

# 1. Daftar kategori sesuai urutan abjad (LabelEncoder selalu mengurutkan abjad)
# Ini adalah daftar kategori dari hasil training kamu kemarin
kategori = [
    'Blazer', 
    'Dress', 
    'Hoodie', 
    'Longsleeve', 
    'Outwear', 
    'Pants', 
    'Shirt', 
    'Skirt', 
    'T-Shirt'
]

# 2. Inisialisasi LabelEncoder
le = LabelEncoder()
le.fit(kategori)

# 3. Simpan menjadi file .pkl
with open('label_encoder.pkl', 'wb') as f:
    pickle.dump(le, f)

print("Sukses! File label_encoder.pkl sekarang sudah berisi kamus kategori kamu.")
print("Daftar urutan kelasnya adalah:")
for i, name in enumerate(le.classes_):
    print(f"Index {i}: {name}")