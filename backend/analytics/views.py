
import logging
import io

import pandas as pd
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response

from .ml_engine import analyze_dataset
from .models import AnalysisHistory
from .serializers import AnalysisHistorySerializer


logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_ROWS = 10000


# -------------------------------------------------
# 1. Health Check API
# -------------------------------------------------

@api_view(["GET"])
def health_check(request):

    return Response({
        "status": "success",
        "application": "DataScope",
        "version": "1.0.0",
        "message": "DataScope backend is running successfully."
    })


# -------------------------------------------------
# 2. CSV Analysis API
# -------------------------------------------------

@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
def analyze_csv(request):

    # Check whether a file was uploaded
    uploaded_file = request.FILES.get("file")

    if uploaded_file is None:

        return Response(
            {"error": "Please upload a CSV file."},
            status=status.HTTP_400_BAD_REQUEST
        )


    # Validate file extension
    if not uploaded_file.name.lower().endswith(".csv"):

        return Response(
            {"error": "Only CSV files are supported."},
            status=status.HTTP_400_BAD_REQUEST
        )


    # Validate file size
    if uploaded_file.size > MAX_FILE_SIZE:

        return Response(
            {"error": "File size cannot exceed 5 MB."},
            status=status.HTTP_400_BAD_REQUEST
        )


    # Read anomaly contamination parameter
    try:

        contamination = float(
            request.data.get("contamination", 0.05)
        )

        if not 0.01 <= contamination <= 0.20:

            raise ValueError()

    except (ValueError, TypeError):

        return Response(
            {
                "error": (
                    "Contamination must be between "
                    "0.01 and 0.20."
                )
            },
            status=status.HTTP_400_BAD_REQUEST
        )


    # Read CSV and execute ML pipeline
    try:

        
        # Convert uploaded binary data into text
        file_content = uploaded_file.read().decode("utf-8-sig")

        # Create an in-memory text file
        csv_buffer = io.StringIO(file_content)

        # Read the CSV dataset
        df = pd.read_csv(
            csv_buffer,
            sep=None,
            engine="python",
            nrows=MAX_ROWS + 1
        )


        # Validate dataset size
        if len(df) > MAX_ROWS:

            return Response(
                {"error": "Maximum 10,000 rows supported."},
                status=status.HTTP_400_BAD_REQUEST
            )


        # Exclude known target columns
        # to avoid using labels as ML features
        features = df.drop(
            columns=[
                "quality",
                "is_anomaly",
                "Class",
                "ds_anomaly",
                "ds_anomaly_score"
            ],
            errors="ignore"
        )


        # Run our machine learning engine
        results = analyze_dataset(
            features,
            contamination=contamination
        )


        overview = results["overview"]

        anomaly_summary = results["anomaly_summary"]


        # Save analysis summary in SQLite
        history = AnalysisHistory.objects.create(

            filename=uploaded_file.name,

            total_rows=overview["total_rows"],

            total_columns=overview["total_columns"],

            numeric_columns=overview["numeric_columns"],

            missing_values=overview["missing_values"],

            total_anomalies=(
                anomaly_summary["total_anomalies"]
            ),

            anomaly_rate=(
                anomaly_summary["anomaly_rate"]
            ),

            contamination=contamination,

            pca_variance=(
                results["pca"]["total_explained_variance"]
            )
        )


        # Add metadata to response
        results["filename"] = uploaded_file.name

        results["analysis_id"] = history.id

        results["created_at"] = (
            history.created_at.isoformat()
        )

        results["status"] = "success"


        return Response(
            results,
            status=status.HTTP_200_OK
        )


    except pd.errors.EmptyDataError:

        return Response(
            {"error": "The uploaded CSV file is empty."},
            status=status.HTTP_400_BAD_REQUEST
        )


    except pd.errors.ParserError:

        return Response(
            {"error": "The CSV format is invalid."},
            status=status.HTTP_400_BAD_REQUEST
        )


    except UnicodeDecodeError:

        return Response(
            {"error": "Please upload a UTF-8 encoded CSV."},
            status=status.HTTP_400_BAD_REQUEST
        )


    except ValueError as error:

        return Response(
            {"error": str(error)},
            status=status.HTTP_400_BAD_REQUEST
        )


    except Exception:

        logger.exception("Dataset analysis failed")

        return Response(
            {"error": "An unexpected analysis error occurred."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


# -------------------------------------------------
# 3. Retrieve Analysis History
# -------------------------------------------------

@api_view(["GET"])
def analysis_history(request):

    history = AnalysisHistory.objects.all()[:50]

    serializer = AnalysisHistorySerializer(
        history,
        many=True
    )

    return Response({
        "status": "success",
        "count": len(serializer.data),
        "history": serializer.data
    })


# -------------------------------------------------
# 4. Clear Analysis History
# -------------------------------------------------

@api_view(["DELETE"])
def clear_history(request):

    AnalysisHistory.objects.all().delete()

    return Response({
        "status": "success",
        "message": "Analysis history cleared successfully."
    })
