# from fastapi import FastAPI, UploadFile, File
# import tensorflow as tf
# import numpy as np
# import pickle
# import io
# from PIL import Image
# from fastapi.middleware.cors import CORSMiddleware

# app = FastAPI()

# # Biar aplikasi HP bisa akses API ini
# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["*"],
#     allow_methods=["*"],
#     allow_headers=["*"],
# )


# # 1. LOAD MODEL DAN KAMUS
# MODEL_PATH = "model_tailor.keras" # Pastikan nama file sesuai
# model = tf.keras.models.load_model(MODEL_PATH)



# # PAKSA model untuk mengenali bentuk inputnya (224x224x3)
# model.build(input_shape=(None, 224, 224, 3))

# # Load kamus label
# with open("label_encoder.pkl", "rb") as f:
#     le = pickle.load(f)

# # Sekarang kita ambil "Pintu Keluar" untuk Vektor dengan cara yang lebih aman
# # Kita cari layer berdasarkan namanya yang kita buat di Colab kemarin yaitu 'vector_layer'
# try:
#     feature_layer = model.get_layer("vector_layer").output
#     vector_model = tf.keras.Model(inputs=model.inputs, outputs=feature_layer)
#     print("Model dan Vektor Extractor berhasil dimuat!")
# except Exception as e:
#     print(f"Terjadi kendala saat mengambil layer vektor: {e}")
#     print("Mencoba cara alternatif pakai urutan layer...")
#     # Jika nama 'vector_layer' tidak ketemu, kita ambil layer ke-2 (GlobalAveragePooling)
#     vector_model = tf.keras.Model(inputs=model.inputs, outputs=model.layers[1].output)
#     print("Berhasil muat menggunakan urutan layer!")






# # 2. FUNGSI PREPROCESSING
# def prepare_image(image_bytes):
#     img = Image.open(io.BytesIO(image_bytes))
#     img = img.convert("RGB")
#     img = img.resize((224, 224))
#     img_array = np.array(img) / 255.0
#     img_array = np.expand_dims(img_array, axis=0)
#     return img_array

# @app.get("/")
# def home():
#     return {"message": "Backend Tailor AI Aktif!"}

# # 3. ENDPOINT UTAMA: PREDIKSI
# @app.post("/predict")
# async def predict(file: UploadFile = File(...)):
#     # Baca gambar yang dikirim dari HP
#     contents = await file.read()
#     input_data = prepare_image(contents)

#     # A. Prediksi Kategori (Softmax)
#     preds = model.predict(input_data)
#     class_idx = np.argmax(preds[0])
#     label_name = le.classes_[class_idx]
#     confidence = float(np.max(preds[0]))

#     # B. Ambil Vektor (1280 dimensi)
#     vector = vector_model.predict(input_data)
#     vector_list = vector[0].tolist()

#     return {
#         "status": "success",
#         "category": label_name,
#         "confidence": confidence,
#         "vector": vector_list # Angka ini yang nanti dikirim ke Supabase
#     }

# if __name__ == "__main__":
#     import uvicorn
#     uvicorn.run(app, host="0.0.0.0", port=8000)




import os
import io
import pickle
import numpy as np
import tensorflow as tf
import bcrypt 
from PIL import Image
from fastapi import FastAPI, UploadFile, File, Form
from supabase import create_client, Client
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv


# 1. --- KONFIGURASI SUPABASE ---
# MASUKKAN DATA DARI DASHBOARD SUPABASE KAMU DI SINI
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# 2. --- LOAD AI (EFFICIENTNET) ---
MODEL_PATH = "model_tailor.keras" # Pastikan nama file sesuai!
model = tf.keras.models.load_model(MODEL_PATH)
model.build(input_shape=(None, 224, 224, 3))

with open("label_encoder.pkl", "rb") as f:
    le = pickle.load(f)

# Ambil layer Vektor (GAP Layer)
try:
    vector_model = tf.keras.Model(inputs=model.inputs, outputs=model.get_layer("vector_layer").output)
except:
    vector_model = tf.keras.Model(inputs=model.inputs, outputs=model.layers[1].output)

# Fungsi Preprocessing
def process_img(image_bytes):
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((224, 224))
    img_array = np.array(img) / 255.0
    return np.expand_dims(img_array, axis=0)

# 3. --- ENDPOINT UNTUK TAILOR (UPLOAD PRODUK) ---
# @app.post("/tailor/upload")
# async def upload_product(name: str = Form(...), id_user: str = Form(...), file: UploadFile = File(...)):
#     contents = await file.read()
    
#     # AI Beraksi: Ambil Kategori & Vektor
#     input_data = process_img(contents)
#     preds = model.predict(input_data)
#     category = le.classes_[np.argmax(preds[0])]
#     vector = vector_model.predict(input_data)[0].tolist()

#     # Simpan File Fisik ke Supabase Storage (Bucket: product-images)
#     filename = f"{id_user}_{os.urandom(4).hex()}.jpg"
#     supabase.storage.from_("product-images").upload(filename, contents)
#     img_url = supabase.storage.from_("product-images").get_public_url(filename)

#     # Simpan Data ke Tabel 'products'
#     data = {
#         "name": name,
#         "id_user": id_user,
#         "kategori": category,
#         "image_url": img_url,
#         "embedding": vector
#     }
#     supabase.table("products").insert(data).execute()

#     return {"message": "Sukses!", "kategori_terdeteksi": category, "url": img_url}




@app.post("/tailor/upload")
async def upload_product(name: str = Form(...), id_user: str = Form(...), file: UploadFile = File(...)):
    try:
        print("1. Menerima file dari HP...")
        contents = await file.read()
        print(f"   -> Nama Produk: {name}, ID User: {id_user}, Ukuran File: {len(contents)} bytes")
        
        # A. AI Beraksi: Ambil Kategori & Vektor
        print("2. Menjalankan model AI (EfficientNet)...")
        input_data = process_img(contents)
        preds = model.predict(input_data)
        category = le.classes_[np.argmax(preds[0])]
        vector = vector_model.predict(input_data)[0].tolist()
        print(f"   -> Kategori Terdeteksi: {category}, Panjang Vektor: {len(vector)}")

        # B. Simpan File Fisik ke Supabase Storage
        filename = f"{id_user}_{os.urandom(4).hex()}.jpg"
        print(f"3. Mengunggah foto ke Supabase Storage dengan nama: {filename}...")
        
        storage_response = supabase.storage.from_("product-images").upload(filename, contents)
        print(f"   -> Respon Storage: {storage_response}")
        
        img_url = supabase.storage.from_("product-images").get_public_url(filename)
        print(f"   -> URL Foto: {img_url}")

        # C. Simpan Data ke Tabel 'products'
        print("4. Menyimpan data teks & vektor ke tabel 'products'...")
        data = {
            "name": name,
            "id_user": id_user,
            "kategori": category,
            "image_url": img_url,
            "embedding": vector
        }
        db_response = supabase.table("products").insert(data).execute()
        print(f"   -> Respon Database: {db_response}")

        print("5. UPLOAD SELESAI DENGAN SUKSES!")
        return {"status": "success", "message": "Sukses!", "kategori_terdeteksi": category, "url": img_url}

    except Exception as e:
        print(f"❌ TERJADI ERROR DI BAGIAN BACKEND: {str(e)}")
        return {"status": "error", "message": str(e)}


# 4. --- ENDPOINT UNTUK CUSTOMER (CARI REKOMENDASI) ---
@app.post("/customer/recommend")
async def get_recommendation(file: UploadFile = File(...)):
    contents = await file.read()
    input_data = process_img(contents)

    # AI Beraksi: Ambil Kategori & Vektor dari foto Kayla
    preds = model.predict(input_data)
    category = le.classes_[np.argmax(preds[0])]
    vector = vector_model.predict(input_data)[0].tolist()

    # MANGGIL FUNGSI SQL (RPC) DI SUPABASE
    # Ini adalah bagian 'Matching' yang kita bahas
    rpc_response = supabase.rpc("match_products", {
        "query_embedding": vector,
        "match_threshold": 0.5, # Minimal mirip 50%
        "match_count": 5,        # Ambil 5 teratas
        "filter_category": category # Filter kategori (Ide Dian!)
    }).execute()

    return {
        "search_category": category,
        "results": rpc_response.data
    }
    
   
   
   
@app.post("/register")
async def register(
    role: str = Form(...),
    name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...)
):
    try:
        clean_email = email.lower().strip()

        # 1. Cek apakah email sudah pernah terdaftar sebelumnya
        check_user = supabase.from_("profiles") \
            .select("*") \
            .eq("email", clean_email) \
            .execute()
        
        if check_user.data and len(check_user.data) > 0:
            return {"status": "error", "message": "Email sudah terdaftar. Silakan gunakan email lain."}

        # 2. Hashing Password menggunakan Bcrypt (Keamanan Skripsi)
        salt = bcrypt.gensalt()
        hashed_password = bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

        # 3. Masukkan data ke tabel 'profiles' di Supabase
        new_user_data = {
            "name": name,
            "email": clean_email,
            "password": hashed_password,
            "role": role.lower().strip() # pastikan 'customer' atau 'tailor'
        }

        response = supabase.table("profiles").insert(new_user_data).execute()

        return {
            "status": "success", 
            "message": "Akun berhasil didaftarkan!",
            "user": response.data
        }

    except Exception as e:
        return {"status": "error", "message": "Terjadi kesalahan server: " + str(e)}   
   
   
   



@app.post("/login")
async def login(identifier: str = Form(...), password: str = Form(...)):
    try:
        # 1. Cari user berdasarkan Email ATAU Nomor Telepon
        response = supabase.from_("profiles") \
            .select("*") \
            .or_(f"email.eq.{identifier.lower().strip()},phone_number.eq.{identifier.strip()}") \
            .execute()

        users = response.data
        if not users or len(users) == 0:
            return {"status": "error", "message": "User tidak ditemukan"}

        user = users[0]
        db_password_hash = user.get('password')

        # Cek jika user belum punya password di database
        if not db_password_hash:
            return {"status": "error", "message": "Password belum diatur di database"}

        # 2. PROSES PENGECEKAN BCRYPT
        # Mengubah password input (string) dan hash dari DB (string) menjadi bytes, lalu dicocokkan
        user_bytes = password.encode('utf-8')
        hash_bytes = db_password_hash.encode('utf-8')

        if bcrypt.checkpw(user_bytes, hash_bytes):
            return {"status": "success", "user": user}
        else:
            return {"status": "error", "message": "Password salah"}

    except Exception as e:
        print(f"Error Login: {str(e)}")
        return {"status": "error", "message": "Terjadi kesalahan pada server"}
    
    
    
    
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)