from django.test import TestCase
from django.urls import reverse

from .registry import LABS


class LabsViewsTests(TestCase):
    def test_home_links_every_lab(self):
        response = self.client.get(reverse("labs:home"))
        self.assertEqual(response.status_code, 200)
        for lab in LABS:
            self.assertContains(response, reverse("labs:lab_detail", args=[lab["slug"]]))

    def test_each_lab_page_renders(self):
        for lab in LABS:
            response = self.client.get(reverse("labs:lab_detail", args=[lab["slug"]]))
            self.assertEqual(response.status_code, 200)
            self.assertContains(response, lab["subtitle"])

    def test_lab1_loads_keygen_script(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab1"]))
        self.assertContains(response, "labs/lab1/keygen.js")

    def test_lab2_loads_wallet_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab2"]))
        for script in ("wordlist.js", "crypto.js", "pipeline.js", "stats.js"):
            self.assertContains(response, f"labs/lab2/{script}")

    def test_lab3_loads_elgamal_script(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab3"]))
        self.assertContains(response, "labs/lab3/elgamal.js")
        self.assertContains(response, "labs/lab3/caesar.js")
        self.assertContains(response, "labs/lab3/cryptanalysis.js")

    def test_lab4_loads_simulation_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab4"]))
        self.assertContains(response, "labs/lab4/sim.js")
        self.assertContains(response, "labs/lab4/plots.js")

    def test_lab5_loads_scripts_and_links_lab4(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab5"]))
        self.assertContains(response, "labs/lab5/sim.js")
        self.assertContains(response, "labs/lab5/plots.js")
        self.assertContains(response, reverse("labs:lab_detail", args=["lab4"]))

    def test_lab6_loads_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab6"]))
        for script in ("integrate.js", "normal.js", "ui.js"):
            self.assertContains(response, f"labs/lab6/{script}")

    def test_lab7_loads_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab7"]))
        for script in ("chisq.js", "data.js", "ui.js"):
            self.assertContains(response, f"labs/lab7/{script}")

    def test_lab8_loads_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab8"]))
        for script in ("lab3/corpus.js", "lab8/conv.js", "lab8/bayes.js", "lab8/ui.js"):
            self.assertContains(response, f"labs/{script}")

    def test_lab9_loads_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab9"]))
        for script in ("regress.js", "ui.js"):
            self.assertContains(response, f"labs/lab9/{script}")

    def test_lab10_loads_scripts(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab10"]))
        for script in ("lab7/chisq.js", "lab9/regress.js", "lab10/poisson.js", "lab10/quadreg.js", "lab10/ui.js"):
            self.assertContains(response, f"labs/{script}")

    def test_unknown_lab_returns_404(self):
        response = self.client.get(reverse("labs:lab_detail", args=["lab999"]))
        self.assertEqual(response.status_code, 404)
