# Quick Start Guide

## Installation

1. **Install Python dependencies**:
```bash
pip install -r requirements.txt
```

This will install:
- `pandas` - Data manipulation
- `numpy` - Numerical computations
- `matplotlib` & `seaborn` - Visualizations
- `scikit-learn` - Machine learning
- `statsmodels` - Statistical analysis
- **`imdlib`** - IMD data download library

## Running the Analysis

### Step 1: Run the script
```bash
python rainfall_analysis.py
```

### Step 2: Choose data source
When prompted, you'll see:
```
Data Source Options:
1. Download real IMD data (requires imdlib)
2. Use sample/simulated data

Enter your choice (1 or 2):
```

**Option 1** (Recommended): Downloads actual IMD rainfall data
- Fetches real historical data from 1926-2025
- Downloads year-by-year (may take 5-10 minutes)
- Saves to `data/varanasi_rainfall_imd.csv`

**Option 2**: Generates simulated data
- Creates synthetic rainfall with realistic patterns
- Useful for testing without internet
- Saves to `data/varanasi_rainfall_sample.csv`

### Step 3: View results
After completion, check:
- `visualizations/rainfall_timeseries.png` - 100-year rainfall pattern
- `visualizations/rainfall_trend.png` - Trend with moving average
- `data/` - CSV files with raw data

## Understanding the Data

**Varanasi Location**:
- Latitude: 25.3176°N
- Longitude: 82.9739°E

**IMD Gridded Data**:
- Resolution: 0.25° × 0.25° grid
- Temporal: Daily rainfall (mm)
- Coverage: 1901-present

## Troubleshooting

**Error: "imdlib not installed"**
```bash
pip install imdlib
```

**Download taking too long?**
- The script downloads 100 years of data year-by-year
- Each year may take a few seconds
- Be patient, this is normal!

**Want to change the year range?**
Edit `rainfall_analysis.py` line ~256:
```python
analyzer.download_imd_data(start_year=1926, end_year=2025)
```

## Next Steps

After getting the basic analysis:
1. Explore seasonal patterns (monsoon vs non-monsoon)
2. Build predictive models using scikit-learn
3. Compare with other cities
4. Analyze climate change trends
