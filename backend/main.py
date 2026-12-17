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
import bcrypt # Import library untuk ngecek password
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
@app.post("/tailor/upload")
async def upload_product(name: str = Form(...), tailor_id: str = Form(...), file: UploadFile = File(...)):
    contents = await file.read()
    
    # AI Beraksi: Ambil Kategori & Vektor
    input_data = process_img(contents)
    preds = model.predict(input_data)
    category = le.classes_[np.argmax(preds[0])]
    vector = vector_model.predict(input_data)[0].tolist()

    # Simpan File Fisik ke Supabase Storage (Bucket: product-images)
    filename = f"{tailor_id}_{os.urandom(4).hex()}.jpg"
    supabase.storage.from_("product-images").upload(filename, contents)
    img_url = supabase.storage.from_("product-images").get_public_url(filename)

    # Simpan Data ke Tabel 'products'
    data = {
        "name": name,
        "tailor_id": tailor_id,
        "kategori": category,
        "image_url": img_url,
        "embedding": vector
    }
    supabase.table("products").insert(data).execute()

    return {"message": "Sukses!", "kategori_terdeteksi": category, "url": img_url}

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
    
   


@app.post("/login")
async def login(identifier: str = Form(...), password: str = Form(...)):
    # 1. Ambil data dengan .execute() saja, tanpa .maybeSingle()
    response = supabase.from_("profiles") \
        .select("*") \
        .or_(f"email.eq.{identifier.lower().strip()},phone_number.eq.{identifier.strip()}") \
        .execute()

    # Supabase Python mengembalikan daftar (list) data
    users = response.data
    
    # Cek apakah daftar user kosong
    if not users or len(users) == 0:
        return {"status": "error", "message": "User tidak ditemukan"}

    # Ambil user pertama dari daftar
    user = users[0]

    # 2. Cek Password
    # Pastikan password di database sama dengan input (untuk sekarang)
    if str(user.get('password')) == str(password):
        return {"status": "success", "user": user}
    else:
        return {"status": "error", "message": "Password salah"}
    
    
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)