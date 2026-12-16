import unittest
from unittest.mock import patch

import wallpapers


class WallpaperSearchTest(unittest.TestCase):
    def test_search_continues_when_bing_fails(self):
        wallpaper = {
            "title": "Mountain lake", "subtitle": "Sunrise",
            "category": "Nature", "url": "https://images.example.test/lake.jpg",
        }
        store = wallpapers.WallpaperStore()
        with patch.object(wallpapers, "_fetch_bing_archive", side_effect=OSError("offline")), \
             patch.object(wallpapers, "_fetch_360_category", return_value=[wallpaper]):
            response = store.list_wallpapers(q="LAKE")

        self.assertEqual(response["items"], [wallpaper])
        self.assertEqual(response["total"], 1)
        self.assertFalse(response["hasMore"])

    def test_search_continues_when_360_fails(self):
        wallpaper = {
            "title": "Mountain lake", "subtitle": "Sunrise",
            "category": "Nature", "url": "https://images.example.test/lake.jpg",
        }
        store = wallpapers.WallpaperStore()
        with patch.object(wallpapers, "_fetch_bing_archive", return_value=[wallpaper]), \
             patch.object(wallpapers, "_fetch_360_category", side_effect=OSError("offline")):
            response = store.list_wallpapers(q="LAKE")
        self.assertEqual(response["items"], [wallpaper])


if __name__ == "__main__":
    unittest.main()
